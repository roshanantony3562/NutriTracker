/**
 * Security regression test: attacks a running PRODUCTION build over HTTP, the way an outsider would.
 * Creates throw-away users and deletes them again. Never prints secrets.
 *
 *   npm run build && npm run start          (terminal 1)
 *   npm run test:security                   (terminal 2)
 *
 * It uses up rate limits on purpose: run it last. It clears the shared counters itself; restart the server to clear
 * the in-memory ones. Refuses to run against a database that isn't on this computer.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import { todayIso } from "../src/lib/dates";
import { startMailSink } from "./mail-sink";
import { signSession } from "../src/lib/session";
import { assertLocalDatabase } from "./local-db";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const DIST = process.env.NEXT_DIST_DIR || ".next";
const prisma = new PrismaClient();
const PASSWORD = "correct-horse-42";
let failures = 0;
let passes = 0;

function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${!cond && detail ? `  — ${detail}` : ""}`);
  if (cond) passes++;
  else failures++;
}
const section = (s: string) => console.log(`\n## ${s}`);

const manifest = JSON.parse(readFileSync(path.join(DIST, "server", "server-reference-manifest.json"), "utf8")) as { node: Record<string, { exportedName: string }> };
const actionId = (name: string) => {
  const id = Object.entries(manifest.node).find(([, v]) => v.exportedName === name)?.[0];
  if (!id) throw new Error(`Action ${name} not in the manifest: run npm run build first`);
  return id;
};
const cookieOf = (token?: string): Record<string, string> => (token ? { cookie: `nt_session=${token}` } : {});

function parseAction(text: string): { ok?: boolean | string; error?: string; foodId?: string } | null {
  const line = text.split("\n").find((l) => l.startsWith("1:"));
  try {
    return line ? JSON.parse(line.slice(2)) : null;
  } catch {
    return null;
  }
}

/** Call a server action with JSON arguments, exactly as the React client does. */
async function call(token: string | undefined, name: string, args: unknown[], opts: { page?: string; headers?: Record<string, string> } = {}) {
  const res = await fetch(BASE + (opts.page ?? "/dashboard"), {
    method: "POST",
    redirect: "manual",
    headers: { "Next-Action": actionId(name), "Content-Type": "text/plain;charset=UTF-8", Accept: "text/x-component", ...cookieOf(token), ...opts.headers },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  return { status: res.status, result: parseAction(text), text, headers: res.headers };
}

/** Call a `(prevState, formData)` server action with any fields the attacker likes. */
async function callForm(token: string | undefined, name: string, fields: Record<string, string>, opts: { page?: string; headers?: Record<string, string> } = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(`_1_${k}`, v);
  fd.append("0", '["$undefined","$K1"]');
  const res = await fetch(BASE + (opts.page ?? "/dashboard"), {
    method: "POST",
    redirect: "manual",
    headers: { "Next-Action": actionId(name), Accept: "text/x-component", ...cookieOf(token), ...opts.headers },
    body: fd,
  });
  const text = await res.text();
  const session = /nt_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
  return { status: res.status, result: parseAction(text), text, session, redirect: res.headers.get("x-action-redirect"), headers: res.headers };
}

const get = (p: string, token?: string, headers: Record<string, string> = {}) => fetch(BASE + p, { redirect: "manual", headers: { ...cookieOf(token), ...headers } });
/** Pages may stream, so a redirect arrives either as a 3xx or inside the page. */
async function sentTo(p: string, target: string, token?: string) {
  const r = await get(p, token);
  const body = await r.text();
  return { ok: (r.status >= 300 && r.status < 400 && !!r.headers.get("location")?.includes(target)) || (r.status === 200 && body.includes(`NEXT_REDIRECT;replace;${target}`)), status: r.status, viaHttp: r.status >= 300 && r.status < 400, body };
}

const stamp = Date.now();
async function makeUser(tag: string) {
  const user = await prisma.user.create({
    data: { email: `sec-${tag}-${stamp}@test.local`, passwordHash: await bcrypt.hash(PASSWORD, 10), name: `Sec ${tag}`, onboarded: true },
  });
  return { user, token: await signSession({ userId: user.id, role: "user", version: 0 }) };
}

async function main() {
  assertLocalDatabase("this test (it creates and deletes users)");
  const date = todayIso();
  await prisma.rateLimit.deleteMany(); // counters live in the database: start clean (this is never a remote one)
  const A = await makeUser("a");
  const B = await makeUser("b");
  const signupEmail = `sec-signup-${stamp}@test.local`;
  const inbox = await startMailSink();
  try {
    // Everything user B owns that user A will go after.
    const shared = await prisma.food.findFirstOrThrow({ where: { createdById: null, nutrients: { isNot: null } }, include: { servings: true, nutrients: true } });
    const bFood = await prisma.food.create({
      data: { name: `Secret B ${stamp}`, category: "recipe", kind: "recipe", diet: "vegan", source: "test", createdById: B.user.id, nutrients: { create: { energyKcal: 100, source: "t" } }, servings: { create: { label: "1", grams: 100, isDefault: true } } },
      include: { servings: true },
    });
    const bLog = await prisma.mealLog.create({
      data: { userId: B.user.id, date, mealType: "lunch", items: { create: { foodId: shared.id, foodName: "B lunch", servingLabel: "1", servingQty: 1, grams: 100, source: "t" } } },
      include: { items: true },
    });
    const bWater = await prisma.hydrationLog.create({ data: { userId: B.user.id, date, ml: 250 } });
    const bWeight = await prisma.weightEntry.create({ data: { userId: B.user.id, date, weightKg: 70 } });
    const bReminder = await prisma.reminder.create({ data: { userId: B.user.id, type: "water", time: "10:00", label: "B only" } });
    await prisma.nutritionGoal.create({ data: { userId: B.user.id, energyKcal: 2222, proteinG: 60, carbsG: 250, fatG: 60, fibreG: 30, waterMl: 2500 } });
    await prisma.userAvatar.create({ data: { userId: B.user.id, data: new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]) } });
    const bReport = await prisma.foodReport.create({ data: { userId: B.user.id, foodId: shared.id, message: "security test report" } });

    section("Unauthenticated access");
    for (const p of ["/api/export", "/api/avatar", "/api/cron/keep-alive", "/api/foods/search?q=rice", `/api/foods/${shared.id}`]) {
      const r = await get(p);
      check(`GET ${p.split("?")[0].replace(shared.id, "<id>")} → 401`, r.status === 401, String(r.status));
    }
    const anonParse = await fetch(`${BASE}/api/parse`, { method: "POST", body: '{"text":"2 idli"}' });
    check("POST /api/parse → 401", anonParse.status === 401, String(anonParse.status));
    for (const p of ["/dashboard", "/log", "/water", "/weight", "/body", "/goals", "/insights", "/settings", "/settings/security", "/workout", "/workout/history", "/workout/customize", "/assistant", "/recipes/new", "/admin", "/admin/workouts", `/admin/food/${shared.id}`, `/food/${shared.id}`]) {
      const r = await sentTo(p, "/login");
      check(`page ${p.replace(shared.id, "<id>")} → /login at the edge, no content`, r.ok && r.viaHttp && !r.body.includes(shared.name), String(r.status));
    }
    // Server actions can be posted to a public page, which skips the middleware's session check.
    const anonWater = await prisma.hydrationLog.count();
    await call(undefined, "addWater", [{ date, ml: 250 }], { page: "/" });
    await call(undefined, "deleteWater", [bWater.id], { page: "/" });
    check("server actions without a session change nothing", (await prisma.hydrationLog.count()) === anonWater);

    section("Tokens");
    const secret = new TextEncoder().encode(process.env.AUTH_SECRET!);
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const bad: Record<string, string> = {
      "tampered signature": A.token.slice(0, -4) + (A.token.endsWith("AAAA") ? "BBBB" : "AAAA"),
      "alg=none": `${b64({ alg: "none" })}.${b64({ sub: A.user.id, role: "admin", v: 0, exp: now + 999 })}.`,
      expired: await new SignJWT({ role: "user", v: 0 }).setProtectedHeader({ alg: "HS256" }).setSubject(A.user.id).setIssuedAt(now - 999).setExpirationTime(now - 10).sign(secret),
      "wrong secret": await new SignJWT({ role: "admin", v: 0 }).setProtectedHeader({ alg: "HS256" }).setSubject(A.user.id).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode("x".repeat(48))),
      "no expiry": await new SignJWT({ role: "user", v: 0 }).setProtectedHeader({ alg: "HS256" }).setSubject(A.user.id).setIssuedAt().sign(secret),
      "old session version": await signSession({ userId: A.user.id, role: "user", version: 99 }),
      "deleted user": await signSession({ userId: "nobody", role: "admin", version: 0 }),
      garbage: "not-a-token",
    };
    for (const [name, t] of Object.entries(bad)) {
      const r = await get("/api/export", t);
      check(`${name} token rejected`, r.status === 401, String(r.status));
    }
    const C = await makeUser("c");
    check("token works before sign-out", (await get("/api/export", C.token)).status === 200);
    await call(C.token, "logout", []);
    const afterLogout = await get("/api/export", C.token);
    check("a copied cookie stops working after sign-out", afterLogout.status === 401, String(afterLogout.status));
    await prisma.user.delete({ where: { id: C.user.id } });

    section("Admin protection and role escalation");
    const before = await prisma.food.findUniqueOrThrow({ where: { id: shared.id } });
    const forgedAdmin = await signSession({ userId: A.user.id, role: "admin", version: 0 }); // signed, but the database says "user"
    for (const [who, t] of [["user", A.token], ["user with a stale admin claim", forgedAdmin]] as const) {
      for (const p of ["/admin", "/admin/workouts", `/admin/food/${shared.id}`]) {
        const r = await sentTo(p, "/dashboard", t);
        check(`${who} can't open ${p.replace(shared.id, "<id>")}`, r.ok && !r.body.includes("Service health"), String(r.status));
      }
      await callForm(t, "adminUpdateFood", { id: shared.id, name: "HACKED", source: "HACKED", energyKcal: "1" });
      await call(t, "adminResolveReport", [bReport.id]);
      const f = await prisma.food.findUniqueOrThrow({ where: { id: shared.id } });
      const rep = await prisma.foodReport.findUniqueOrThrow({ where: { id: bReport.id } });
      check(`${who} can't run admin actions`, f.name === before.name && f.source === before.source && rep.status === "open");
    }
    // Positive controls: the same calls work for someone who is allowed, so "blocked" above really means blocked.
    const admin = await prisma.user.create({ data: { email: `sec-admin-${stamp}@test.local`, passwordHash: "x", role: "admin", onboarded: true } });
    const adminToken = await signSession({ userId: admin.id, role: "admin", version: 0 });
    const temp = await prisma.food.create({ data: { name: `sec temp ${stamp}`, category: "other", diet: "vegan", source: "test" } });
    await callForm(adminToken, "adminUpdateFood", { id: temp.id, name: "Edited by admin", source: "test source", energyKcal: "1" });
    await call(adminToken, "adminResolveReport", [bReport.id]);
    const edited = await prisma.food.findUniqueOrThrow({ where: { id: temp.id } });
    check("control: a real admin can do both", edited.name === "Edited by admin" && (await prisma.foodReport.findUniqueOrThrow({ where: { id: bReport.id } })).status === "resolved");
    await prisma.food.delete({ where: { id: temp.id } });

    const evil = { role: "admin", id: B.user.id, userId: B.user.id, passwordHash: "x", sessionVersion: "50", email: "evil@test.local" };
    await callForm(A.token, "savePreferences", { ...evil, name: "Sec a", dietPattern: "vegan", wellnessGoal: "balanced" });
    await callForm(A.token, "saveProfileSection", { ...evil, section: "personal", name: "Sec a" });
    await callForm(A.token, "saveGoals", { ...evil, energyKcal: "2000", proteinG: "60", carbsG: "250", fatG: "60", fibreG: "30", waterMl: "2500" });
    await call(A.token, "addWater", [{ date, ml: 111, userId: B.user.id }]);
    const a2 = await prisma.user.findUniqueOrThrow({ where: { id: A.user.id } });
    check("control: A's own edits were saved", a2.dietPattern === "vegan" && (await prisma.nutritionGoal.findUnique({ where: { userId: A.user.id } }))?.basis === "user_set" && (await prisma.hydrationLog.count({ where: { userId: A.user.id, ml: 111 } })) === 1);
    check("extra role / password / email fields are ignored", a2.role === "user" && a2.passwordHash === A.user.passwordHash && a2.email === A.user.email && a2.sessionVersion === 0);
    const b2 = await prisma.user.findUniqueOrThrow({ where: { id: B.user.id }, include: { goal: true, hydrationLogs: true } });
    check("a supplied userId never redirects a write to someone else", b2.name === "Sec b" && b2.goal?.energyKcal === 2222 && b2.hydrationLogs.length === 1);
    const su = await callForm(undefined, "signup", { ...evil, email: signupEmail, password: PASSWORD, name: "S" }, { page: "/signup" });
    const signupCookie = (r: typeof su) => ({ cookie: /nt_signup=[^;]+/.exec(r.headers.get("set-cookie") ?? "")?.[0] ?? "" });
    const confirm = (code: string, headers: Record<string, string>, extra = {}) => callForm(undefined, "verifySignup", { ...extra, code }, { page: "/signup/verify", headers });
    const noUser = async (email: string) => !(await prisma.user.findUnique({ where: { email } }));
    check("sign-up alone creates no account and no session", !!inbox.code(signupEmail) && !su.session && (await noUser(signupEmail)), `${su.status} ${JSON.stringify(su.result)}`);
    await confirm(inbox.code(signupEmail) ?? "", {});
    check("a code without its own sign-up cookie is refused", await noUser(signupEmail));
    const done = await confirm(inbox.code(signupEmail) ?? "", signupCookie(su), evil);
    const suUser = await prisma.user.findUnique({ where: { email: signupEmail } });
    check("control: the right code creates the account and signs in", !!suUser && !!done.session, `${done.status} ${JSON.stringify(done.result)}`);
    check("sign-up with role=admin creates a normal user", suUser?.role === "user");
    const again = await confirm(inbox.code(signupEmail) ?? "", signupCookie(su));
    check("a used code gives no second session", !again.session, String(again.status));

    const guessEmail = `sec-guess-${stamp}@test.local`;
    const gs = await callForm(undefined, "signup", { email: guessEmail, password: PASSWORD }, { page: "/signup" });
    const right = inbox.code(guessEmail) ?? "";
    const wrong = right === "000000" ? "111111" : "000000";
    await Promise.all(Array.from({ length: 8 }, () => confirm(wrong, signupCookie(gs))));
    const late = await confirm(right, signupCookie(gs));
    check("after 5 wrong guesses even the right code is refused", !!right && !late.session && (await noUser(guessEmail)), JSON.stringify(late.result));

    const known = await callForm(undefined, "signup", { email: A.user.email, password: PASSWORD }, { page: "/signup" });
    check("sign-up answers the same for a registered email", known.status === gs.status && known.redirect === gs.redirect && !inbox.code(A.user.email) && inbox.mails.some((m) => m.to === A.user.email), `${known.status}/${gs.status}`);

    section("User A against user B's data (IDOR)");
    await call(A.token, "deleteLogItem", [bLog.items[0].id]);
    await call(A.token, "updateLogItem", [{ itemId: bLog.items[0].id, servingId: shared.servings[0]?.id ?? "x", quantity: 9 }]);
    await call(A.token, "deleteWater", [bWater.id]);
    await call(A.token, "deleteWeightEntry", [bWeight.id]);
    await call(A.token, "deleteReminder", [bReminder.id]);
    await callForm(A.token, "saveReminder", { id: bReminder.id, type: "meal", time: "23:59", label: "HACKED" });
    const item = await prisma.mealLogItem.findUnique({ where: { id: bLog.items[0].id } });
    check("B's food log is untouched", item?.servingQty === 1);
    check("B's water record is untouched", !!(await prisma.hydrationLog.findUnique({ where: { id: bWater.id } })));
    check("B's weight record is untouched", !!(await prisma.weightEntry.findUnique({ where: { id: bWeight.id } })));
    check("B's reminder is untouched", (await prisma.reminder.findUnique({ where: { id: bReminder.id } }))?.label === "B only");
    check("B's private food: API 404", (await get(`/api/foods/${bFood.id}`, A.token)).status === 404);
    check("B's private food: page shows nothing", !(await (await get(`/food/${bFood.id}`, A.token)).text()).includes(bFood.name));
    check("B's private food: not in search", !(await (await get(`/api/foods/search?q=${encodeURIComponent(bFood.name)}`, A.token)).text()).includes(bFood.id));
    const useB = await call(A.token, "addLogItem", [{ date, mealType: "lunch", foodId: bFood.id, servingId: bFood.servings[0].id, quantity: 1 }]);
    const recB = await call(A.token, "createRecipe", [{ name: "steal", servings: 1, ingredients: [{ foodId: bFood.id, grams: 100 }] }]);
    check("B's private food can't be logged or used in A's recipe", useB.result?.ok === false && recB.result?.ok === false);
    const manual = { name: "HACKED", type: "dish", diet: "vegan", servingSizeG: "100", unit: "g", energyKcal: "100" };
    const recipe = { name: "HACKED", servings: 1, mealTypes: ["lunch"], ingredients: [{ foodId: shared.id, grams: 100 }] };
    for (const [whose, id] of [["B's private food", bFood.id], ["a shared catalogue food", shared.id]] as const) {
      const was = await prisma.food.findUniqueOrThrow({ where: { id } });
      const tries = [await call(A.token, "updateManualProduct", [id, manual]), await call(A.token, "updateRecipe", [id, recipe]), await call(A.token, "deleteOwnFood", [id])];
      const now = await prisma.food.findUnique({ where: { id } });
      check(`A can't edit or delete ${whose}`, tries.every((t) => t.result?.ok === false) && now?.name === was.name && now.source === was.source, JSON.stringify(tries.map((t) => t.result)));
    }
    await call(A.token, "deleteOwnFood", [{ not: "x" }]);
    check("a filter object instead of an id deletes no food", !!(await prisma.food.findUnique({ where: { id: bFood.id } })));
    check("A can't open the edit page of B's food", !(await (await get(`/food/${bFood.id}/edit`, A.token)).text()).includes(bFood.name));
    // Positive control: the same calls work on A's own food, and the diary keeps what was logged.
    const mine = (await call(A.token, "saveManualProduct", [{ ...manual, name: "Mine" }])).result?.foodId as string;
    const mineServing = await prisma.foodServing.findFirstOrThrow({ where: { foodId: mine } });
    await call(A.token, "addLogItem", [{ date, mealType: "lunch", foodId: mine, servingId: mineServing.id, quantity: 1 }]);
    const upd = await call(A.token, "updateManualProduct", [mine, { ...manual, name: "Mine 2", energyKcal: "200" }]);
    const changed = await prisma.food.findUnique({ where: { id: mine }, include: { nutrients: true } });
    const inUse = await call(A.token, "createRecipe", [{ ...recipe, ingredients: [{ foodId: mine, grams: 50 }] }]);
    const blocked = await call(A.token, "deleteOwnFood", [mine]);
    const recipeGone = await call(A.token, "deleteOwnFood", [inUse.result?.foodId]);
    const gone = await call(A.token, "deleteOwnFood", [mine]);
    const kept = await prisma.mealLogItem.findFirst({ where: { mealLog: { userId: A.user.id }, foodName: "Mine" } });
    check("control: A can edit and delete their own food", upd.result?.ok === true && changed?.name === "Mine 2" && changed.nutrients?.energyKcal === 200 && recipeGone.result?.ok === true && gone.result?.ok === true && !(await prisma.food.findUnique({ where: { id: mine } })), JSON.stringify([upd.result, recipeGone.result, gone.result]));
    check("an ingredient of A's recipe can't be deleted first", blocked.result?.ok === false, JSON.stringify(blocked.result));
    check("meals logged with a deleted food keep their values", kept?.energyKcal === 100 && kept.foodId === null);
    check("A's photo request never returns B's photo", (await get("/api/avatar", A.token)).status === 404);
    const exp = await (await get("/api/export", A.token)).text();
    check("A's export has none of B's data", !exp.includes("B lunch") && !exp.includes("B only") && !exp.includes(B.user.id) && !exp.includes(B.user.email));
    check("exports never contain password hashes", !exp.includes("passwordHash") && !exp.includes("$2"));

    section("Injection and malformed input");
    const w1 = await prisma.hydrationLog.create({ data: { userId: A.user.id, date, ml: 100 } });
    const w2 = await prisma.hydrationLog.create({ data: { userId: A.user.id, date, ml: 100 } });
    await call(A.token, "deleteWater", [{ not: "x" }]);
    check("a query-operator object isn't accepted as an id (water)", (await prisma.hydrationLog.count({ where: { id: { in: [w1.id, w2.id] } } })) === 2);
    const r1 = await prisma.reminder.create({ data: { userId: A.user.id, type: "water", time: "10:00" } });
    await call(A.token, "deleteReminder", [{ not: "x" }]);
    check("a query-operator object isn't accepted as an id (reminder)", !!(await prisma.reminder.findUnique({ where: { id: r1.id } })));
    const sqli = await get(`/api/foods/search?q=${encodeURIComponent("' OR 1=1 --")}&offset=${encodeURIComponent("0; DROP TABLE User")}`, A.token);
    check("SQL metacharacters in search are harmless", sqli.status === 200 && (await prisma.user.count()) > 0);
    const xss = `<img src=x onerror=alert(1)>${stamp}`;
    await callForm(A.token, "saveProfileSection", { section: "personal", name: xss });
    const xssPage = await (await get("/dashboard", A.token)).text();
    check("HTML in a profile name is escaped", !xssPage.includes(xss) && !xssPage.includes("<img src=x onerror"));
    const big = await fetch(`${BASE}/api/parse`, { method: "POST", headers: { ...cookieOf(A.token), "Content-Type": "application/json" }, body: JSON.stringify({ text: "x".repeat(3_000_000) }) });
    check("an oversized JSON body is refused (413)", big.status === 413, String(big.status));

    section("CSRF and open redirect");
    const waterCount = () => prisma.hydrationLog.count({ where: { userId: A.user.id } });
    let n = await waterCount();
    const xo = await call(A.token, "addWater", [{ date, ml: 50 }], { headers: { origin: "https://evil.example" } });
    check("a cross-origin server action is refused", (await waterCount()) === n, String(xo.status));
    n = await waterCount();
    const sfs = await call(A.token, "addWater", [{ date, ml: 50 }], { headers: { "sec-fetch-site": "cross-site" } });
    check("a cross-site request without an Origin is refused", (await waterCount()) === n && sfs.status === 403, String(sfs.status));
    for (const next of ["/\\evil.example", "//evil.example", "/\t/evil.example", "/.//evil.example", "https://evil.example"]) {
      const r = await callForm(undefined, "login", { email: A.user.email, password: PASSWORD, next }, { page: "/login" });
      check(`login next=${JSON.stringify(next)} stays on this site`, !!r.session && !!r.redirect && !r.redirect.includes("evil"), String(r.redirect ?? r.status));
    }

    section("Response headers and caching");
    const page = await get("/login");
    const h = page.headers;
    const csp = h.get("content-security-policy") ?? "";
    const scriptSrc = /script-src ([^;]*)/.exec(csp)?.[1] ?? "";
    check("CSP uses nonces, without unsafe-inline or unsafe-eval scripts", scriptSrc.includes("'nonce-") && !scriptSrc.includes("unsafe"), csp || "no CSP");
    check("CSP blocks framing, plugins and <base>", /frame-ancestors 'none'/.test(csp) && /object-src 'none'/.test(csp) && /base-uri 'none'/.test(csp));
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    const scripts = (await page.text()).match(/<script\b[^>]*>/g) ?? [];
    check("every script tag carries this response's nonce", !!nonce && scripts.length > 0 && scripts.every((s) => s.includes(`nonce="${nonce}"`)), `${scripts.length} scripts`);
    check("the nonce changes per response", !((await get("/login")).headers.get("content-security-policy") ?? "").includes(nonce ?? "'nonce-"));
    check("nosniff, frame, referrer and permissions headers", h.get("x-content-type-options") === "nosniff" && h.get("x-frame-options") === "DENY" && !!h.get("referrer-policy") && !!h.get("permissions-policy"));
    check("HSTS is sent in production", !!h.get("strict-transport-security"));
    check("no X-Powered-By", !h.get("x-powered-by"));
    for (const p of ["/api/foods/search?q=rice", `/api/foods/${shared.id}`, "/api/export", "/dashboard"]) {
      check(`${p.split("?")[0].replace(shared.id, "<id>")} isn't cacheable`, /no-store/.test((await get(p, A.token)).headers.get("cache-control") ?? ""));
    }
    const bAv = await get("/api/avatar", B.token);
    check("profile photo varies by cookie", /cookie/i.test(bAv.headers.get("vary") ?? ""), String(bAv.headers.get("vary")));

    section("Secrets in browser code");
    const walk = (d: string): string[] => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
    const files = [...walk(path.join(DIST, "static")), ...walk("public")].map((f) => readFileSync(f));
    for (const k of ["AUTH_SECRET", "GEMINI_API_KEY", "DATABASE_URL"]) {
      const v = process.env[k];
      check(`${k}: neither value nor key pattern in ${files.length} public files`, !v || !files.some((f) => f.includes(v)));
    }
    check("no Google API key pattern in public files", !files.some((f) => /AIza[0-9A-Za-z_-]{30,}/.test(f.toString("latin1"))));
    check("no source maps published", !walk(path.join(DIST, "static")).some((f) => f.endsWith(".map")));
    const loginHtml = await (await get("/login")).text();
    if (process.env.DEMO_LOGINS !== "true") {
      check("the login page doesn't print the admin password", !loginHtml.includes("admin1234"));
      for (const [email, password] of [["admin@nutritrack.local", "admin1234"], ["demo@nutritrack.local", "demo1234"]]) {
        const r = await callForm(undefined, "login", { email, password }, { page: "/login" });
        check(`published login ${email.split("@")[0]} doesn't work in production`, !r.session);
      }
    }

    section("Brute force and abuse");
    const statuses = await Promise.all(Array.from({ length: 40 }, () => callForm(undefined, "login", { email: B.user.email, password: "wrong-guess" }, { page: "/login" })));
    const guesses = statuses.filter((r) => r.result?.error === "Email or password is incorrect").length;
    check("40 parallel guesses: at most 5 are actually tried", guesses <= 5, `${guesses} tried`);
    const lockedRight = await callForm(undefined, "login", { email: B.user.email, password: PASSWORD }, { page: "/login" });
    check("a locked account refuses even the right password", !lockedRight.session);
    let sprayed = 0;
    for (let i = 0; i < 130; i++) {
      const r = await callForm(undefined, "login", { email: `nobody${i}-${stamp}@test.local`, password: "x" }, { page: "/login", headers: { "x-forwarded-for": `10.9.${i >> 8}.${i & 255}` } });
      if (r.result?.error === "Email or password is incorrect") sprayed++;
    }
    check("faking X-Forwarded-For doesn't lift the sign-in limit", sprayed < 130, `${sprayed}/130 tried`);
    for (let i = 0; i < 60; i++) {
      await callForm(undefined, "signup", { email: `sec-flood-${i}-${stamp}@test.local`, password: PASSWORD }, { page: "/signup", headers: { "x-forwarded-for": `10.8.0.${i}` } });
    }
    const sent = inbox.mails.filter((m) => m.to.startsWith("sec-flood-")).length;
    check("mass sign-up is limited", sent > 0 && sent < 60, `${sent}/60 emails sent`);
    const flood = await Promise.all(Array.from({ length: 60 }, () => fetch(`${BASE}/api/parse`, { method: "POST", headers: { ...cookieOf(A.token), "Content-Type": "application/json" }, body: '{"text":"idli"}' }).then((r) => ({ s: r.status, ra: r.headers.get("retry-after") }))));
    check("API flood gets 429 with Retry-After", flood.some((r) => r.s === 429 && !!r.ra), `${flood.filter((r) => r.s === 200).length}/60 served`);
    check("the limit is per user: B is unaffected", (await fetch(`${BASE}/api/parse`, { method: "POST", headers: { ...cookieOf(B.token), "Content-Type": "application/json" }, body: '{"text":"idli"}' })).status === 200);
  } finally {
    await prisma.user.deleteMany({ where: { email: { startsWith: "sec-", endsWith: `-${stamp}@test.local` } } });
    await prisma.rateLimit.deleteMany();
  }
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exitCode = failures ? 1 : 0;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
