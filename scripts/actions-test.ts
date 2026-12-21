/**
 * Server-action integration test against a running PRODUCTION build (`npm run build && npm run start`).
 * Exercises the full demo workflow with a throw-away user, then deletes it:
 * signup → preferences → log meals → edit/delete → Gap Radar → Smart Swap (reject → alternative → accept → log)
 * → water → cross-user isolation → wrong-password login → login rate limit → account deletion.
 * Run: npm run test:actions
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { todayIso } from "../src/lib/dates";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const prisma = new PrismaClient();
let failures = 0;
const check = (name: string, cond: boolean, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${!cond && detail ? `  — ${detail}` : ""}`);
  if (!cond) failures++;
};

// Map exported action names → ids from the build manifest.
const manifest = JSON.parse(readFileSync(path.join(process.env.NEXT_DIST_DIR || ".next", "server", "server-reference-manifest.json"), "utf8")) as {
  node: Record<string, { exportedName: string }>;
};
const actionId = (name: string) => {
  const id = Object.entries(manifest.node).find(([, v]) => v.exportedName === name)?.[0];
  if (!id) throw new Error(`Action ${name} not in manifest — run npm run build first`);
  return id;
};

let cookie = "";

/** Invoke a JSON-argument server action exactly as the React client does. */
async function call(name: string, ...args: unknown[]): Promise<{ ok?: boolean; error?: string; foodId?: string } | null> {
  const res = await fetch(`${BASE}/dashboard`, {
    method: "POST",
    headers: { "Next-Action": actionId(name), "Content-Type": "text/plain;charset=UTF-8", Accept: "text/x-component", cookie },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  // RSC payload: the action result is the row "1:{...}"
  const line = text.split("\n").find((l) => l.startsWith("1:"));
  try {
    return line ? JSON.parse(line.slice(2)) : null;
  } catch {
    return null;
  }
}

/** Submit a server-action <form> the way a browser without JS does (progressive enhancement). */
async function submitForm(page: string, fields: Record<string, string>) {
  const html = await (await fetch(BASE + page, { headers: { cookie } })).text();
  // Pick the form that contains the first field we want to submit.
  const firstField = Object.keys(fields)[0];
  const forms = html.split("<form").slice(1).map((f) => f.slice(0, f.indexOf("</form>")));
  const form = forms.find((f) => f.includes(`name="${firstField}"`)) ?? forms[0] ?? "";
  const fd = new FormData();
  for (const m of form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?/g)) {
    fd.append(m[1].replace(/&amp;/g, "&"), (m[2] ?? "").replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
  }
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  const res = await fetch(BASE + page, { method: "POST", body: fd, headers: { cookie }, redirect: "manual" });
  const set = res.headers.get("set-cookie");
  if (set?.startsWith("nt_session=")) cookie = set.split(";")[0];
  return { status: res.status, location: res.headers.get("location"), text: res.status === 200 ? await res.text() : "" };
}

async function main() {
  const email = `action-test-${Date.now()}@test.local`;
  const date = todayIso();

  // 1. Sign up (form)
  const su = await submitForm("/signup", { email, password: "testpass123", name: "Action Test" });
  const user = await prisma.user.findUnique({ where: { email }, include: { goal: true } });
  check("signup creates user, hashes password, sets session", !!user && user.passwordHash !== "testpass123" && cookie.startsWith("nt_session="), `${su.status}`);
  check("new user gets general-reference goals", user?.goal?.basis === "general_reference");
  if (!user) throw new Error("signup failed");

  try {
    // 2. Preferences (form)
    await submitForm("/onboarding", {
      name: "Action Test",
      dietPattern: "vegetarian",
      wellnessGoal: "more_protein",
      budgetPerMealInr: "60", // removed feature: must be ignored
      dislikes: "Bitter Gourd, okra",
      allergies: "peanut",
      availableIngredients: "",
    });
    const u2 = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    check("preferences saved (diet, normalised lists)", u2.dietPattern === "vegetarian" && u2.dislikes === '["bitter gourd","okra"]' && u2.onboarded);
    check("removed budget field is ignored (not stored)", u2.budgetPerMealInr === null);
    check("weight not stored when weight features are off", u2.weightKg === null && !u2.weightFeatures);

    // 3. Log meals
    const food = (name: string) => prisma.food.findFirstOrThrow({ where: { name }, include: { servings: true, nutrients: true } });
    const idli = await food("Idli");
    const sambar = await food("Sambar");
    const rice = await food("Kerala matta rice (cooked)");
    const def = (f: Awaited<ReturnType<typeof food>>) => f.servings.find((s) => s.isDefault)!.id;
    const r1 = await call("addLogItem", { date, mealType: "breakfast", foodId: idli.id, servingId: def(idli), quantity: 2 });
    await call("addLogItem", { date, mealType: "breakfast", foodId: sambar.id, servingId: def(sambar), quantity: 1 });
    await call("addLogItem", { date, mealType: "lunch", foodId: rice.id, servingId: def(rice), quantity: 1.5 });
    await call("addLogItem", { date, mealType: "lunch", foodId: sambar.id, servingId: def(sambar), quantity: 1 });
    check("addLogItem returns ok", r1?.ok === true, JSON.stringify(r1));
    const items = await prisma.mealLogItem.findMany({ where: { mealLog: { userId: user.id, date } } });
    check("4 items logged", items.length === 4, String(items.length));
    const idliItem = items.find((i) => i.foodName === "Idli")!;
    // 2 × "2 idlis" (80 g) = 160 g; 132 kcal/100 g → 211.2 kcal
    check("serving conversion + nutrient snapshot correct (2 × 2 idlis = 160 g, 211.2 kcal)", idliItem.grams === 160 && idliItem.energyKcal === 211.2, `${idliItem.grams} g ${idliItem.energyKcal}`);

    const bad = await call("addLogItem", { date, mealType: "lunch", foodId: rice.id, servingId: def(rice), quantity: 0 });
    check("zero quantity rejected", bad?.ok === false);
    const future = await call("addLogItem", { date: "2999-01-01", mealType: "lunch", foodId: rice.id, servingId: def(rice), quantity: 1 });
    check("future date rejected", future?.ok === false);

    // 3b. Multi-item meals: several foods in one meal slot, one MealLog row, totals = sum of items
    const chutney = await food("Coconut chutney");
    await call("addLogItem", { date, mealType: "breakfast", foodId: chutney.id, servingId: def(chutney), quantity: 1 });
    const breakfast = await prisma.mealLog.findMany({ where: { userId: user.id, date, mealType: "breakfast" }, include: { items: true } });
    check("three foods share one breakfast log", breakfast.length === 1 && breakfast[0].items.length === 3, `${breakfast.length} logs / ${breakfast[0]?.items.length} items`);
    const sum = breakfast[0].items.reduce((s, i) => s + (i.energyKcal ?? 0), 0);
    const logHtml = await (await fetch(`${BASE}/log?meal=breakfast&date=${date}`, { headers: { cookie } })).text();
    check("Log Food tray lists every breakfast item", ["Idli", "Sambar", "Coconut chutney"].every((n) => logHtml.includes(n)) && logHtml.includes("3 items"));
    check("Log Food tray shows the combined breakfast kcal", logHtml.includes(`>${Math.round(sum).toLocaleString("en-IN")}<`), String(Math.round(sum)));

    // 3c. Duplicate submissions: same client key twice → one row
    const key = `dup-${Date.now()}-abcdef`;
    const d1 = await call("addLogItem", { date, mealType: "breakfast", foodId: chutney.id, servingId: def(chutney), quantity: 1, clientKey: key });
    const d2 = await call("addLogItem", { date, mealType: "breakfast", foodId: chutney.id, servingId: def(chutney), quantity: 1, clientKey: key });
    const dupCount = await prisma.mealLogItem.count({ where: { clientKey: key } });
    check("double-submitted add creates one item", d1?.ok === true && d2?.ok === true && dupCount === 1, `${dupCount}`);
    await prisma.mealLogItem.deleteMany({ where: { clientKey: key } });
    const badKey = await call("addLogItem", { date, mealType: "breakfast", foodId: chutney.id, servingId: def(chutney), quantity: 1, clientKey: "x" });
    check("malformed client key rejected", badKey?.ok === false);

    // 4. Edit & delete
    const one = idli.servings.find((s) => s.label === "1 idli")!;
    await call("updateLogItem", { itemId: idliItem.id, servingId: one.id, quantity: 3 });
    const upd = await prisma.mealLogItem.findUniqueOrThrow({ where: { id: idliItem.id } });
    check("edit recalculates (3 × 1 idli = 120 g, 158.4 kcal)", upd.grams === 120 && upd.energyKcal === 158.4, `${upd.grams} ${upd.energyKcal}`);
    await call("addLogItem", { date, mealType: "snack", foodId: idli.id, servingId: def(idli), quantity: 1 });
    const snack = await prisma.mealLogItem.findFirstOrThrow({ where: { mealLog: { userId: user.id, mealType: "snack" } } });
    await call("deleteLogItem", snack.id);
    check("delete removes item and empty meal slot", (await prisma.mealLog.count({ where: { userId: user.id, mealType: "snack" } })) === 0);
    const chutneyItem = await prisma.mealLogItem.findFirstOrThrow({ where: { mealLog: { userId: user.id, mealType: "breakfast" }, foodName: "Coconut chutney" } });
    await call("deleteLogItem", chutneyItem.id);
    check("deleting one item keeps the rest of the meal", (await prisma.mealLogItem.count({ where: { mealLog: { userId: user.id, mealType: "breakfast" } } })) === 2);

    // 5. Dashboard / Radar render with the new data
    const dash = await (await fetch(`${BASE}/dashboard`, { headers: { cookie } })).text();
    const dayKcal = (await prisma.mealLogItem.findMany({ where: { mealLog: { userId: user.id, date } } })).reduce((s, i) => s + (i.energyKcal ?? 0), 0);
    check("dashboard shows the updated day total", dash.includes(`>${Math.round(dayKcal).toLocaleString("en-IN")}</b>`), String(Math.round(dayKcal)));
    check("dashboard meal tiles show 2 of 4 logged", dash.includes("2 of 4 logged"));
    check("dashboard has no budget wording", !dash.includes("budget"));
    const radar = await (await fetch(`${BASE}/radar?meal=dinner`, { headers: { cookie } })).text();
    check("Gap Radar flags a possible gap with the 'not a diagnosis' caveat", radar.includes("Possibly low") && radar.includes("not a diagnosis"));

    // 6. Smart Swap: generate → reject → alternative → accept → log
    const g = await call("generateSuggestions", { date, mealType: "dinner" });
    let pending = await prisma.mealSuggestion.findMany({ where: { userId: user.id, date, mealType: "dinner", status: "pending" }, include: { food: true }, orderBy: { rank: "asc" } });
    check("generate returns ok with ≥ 2 options", g?.ok === true && pending.length >= 2, `${JSON.stringify(g)} ${pending.length}`);
    check("all options vegetarian/vegan", pending.every((p) => ["vegan", "vegetarian"].includes(p.food.diet)));
    check("no option contains a declared allergen or dislike", pending.every((p) => !/peanut|bitter gourd|okra/i.test(`${p.food.allergens} ${p.food.ingredients} ${p.food.name}`)));
    check("options stored in 'gap' mode with 4-factor explanations and a 'why'", pending.every((p) => p.mode === "gap" && JSON.parse(p.explanation).length === 4 && typeof JSON.parse(p.gapNutrients).why === "string"));
    check("up to 6 options ranked (recommended + alternatives)", pending.length >= 3 && pending.length <= 6, String(pending.length));
    const radar2 = await (await fetch(`${BASE}/radar?meal=dinner&date=${date}`, { headers: { cookie } })).text();
    check("suggestions page shows Log This Meal, Add to Meal Plan and Show Alternatives", ["Log This Meal", "Add to Meal Plan", "Show Alternatives"].every((t) => radar2.includes(t)));
    const first = pending[0];
    await call("rejectSuggestion", { id: first.id, reason: "Takes too long" });
    const fb = await prisma.userFeedback.findFirst({ where: { suggestionId: first.id } });
    pending = await prisma.mealSuggestion.findMany({ where: { userId: user.id, date, mealType: "dinner", status: "pending" }, include: { food: true }, orderBy: { rank: "asc" } });
    check("reject records feedback with reason", fb?.action === "rejected" && fb.reason === "Takes too long");
    check("reject regenerates alternatives, rejected item demoted", pending.length >= 2 && pending[0].foodId !== first.foodId);
    const pick = pending[0];
    await call("acceptSuggestion", pick.id);
    const acc = await prisma.mealSuggestion.findUniqueOrThrow({ where: { id: pick.id } });
    check("accept → status accepted, other pending cleared", acc.status === "accepted" && (await prisma.mealSuggestion.count({ where: { userId: user.id, status: "pending" } })) === 0);
    const dash2 = await (await fetch(`${BASE}/dashboard`, { headers: { cookie } })).text();
    check("dashboard plan shows accepted suggestion", dash2.includes(pick.food.name.replace(/&/g, "&amp;")) && dash2.includes("I ate this"));
    await call("logPlannedSuggestion", pick.id);
    check(
      "'I ate this' logs it to dinner",
      (await prisma.mealLogItem.count({ where: { mealLog: { userId: user.id, mealType: "dinner" }, foodId: pick.foodId } })) === 1 &&
        (await prisma.mealSuggestion.findUniqueOrThrow({ where: { id: pick.id } })).status === "logged",
    );

    // 6b. "Log This Meal" straight from a suggestion (snack), double tap logs once
    await call("generateSuggestions", { date, mealType: "snack" });
    const snackOpt = await prisma.mealSuggestion.findFirstOrThrow({ where: { userId: user.id, date, mealType: "snack", status: "pending" }, orderBy: { rank: "asc" } });
    const [l1, l2] = await Promise.all([call("logSuggestionNow", snackOpt.id), call("logSuggestionNow", snackOpt.id)]);
    const snackItems = await prisma.mealLogItem.count({ where: { mealLog: { userId: user.id, date, mealType: "snack" }, foodId: snackOpt.foodId } });
    check("Log This Meal logs the option once, even on a double tap", [l1, l2].some((r) => r?.ok === true) && snackItems === 1, `${JSON.stringify([l1, l2])} ${snackItems}`);
    check("Log This Meal clears the slot's other options", (await prisma.mealSuggestion.count({ where: { userId: user.id, date, mealType: "snack", status: "pending" } })) === 0);
    const again = await call("generateSuggestions", { date, mealType: "snack" });
    const next = await prisma.mealSuggestion.findMany({ where: { userId: user.id, date, mealType: "snack", status: "pending" }, orderBy: { rank: "asc" } });
    check("re-ranking after eating avoids the food already eaten today", again?.ok !== false && next[0]?.foodId !== snackOpt.foodId);

    // 7. Water
    await call("addWater", { date, ml: 250 });
    await call("addWater", { date, ml: 500 });
    const tooMuch = await call("addWater", { date, ml: 99999 });
    const w = await prisma.hydrationLog.findMany({ where: { userId: user.id } });
    check("water adds and validates", w.reduce((s, x) => s + x.ml, 0) === 750 && tooMuch?.ok === false);
    await call("deleteWater", w[0].id);
    check("water delete", (await prisma.hydrationLog.count({ where: { userId: user.id } })) === 1);

    // 8. Goals (form) — refuses extreme restriction
    const lowGoal = await submitForm("/goals", { energyKcal: "800", proteinG: "50", carbsG: "200", fatG: "50", fibreG: "25", waterMl: "2000" });
    check("goal form refuses < 1000 kcal", lowGoal.text.includes("below 1000 kcal") && (await prisma.nutritionGoal.findUnique({ where: { userId: user.id } }))?.basis === "general_reference");

    // 8b. Profile & Settings section editors (forms, progressive enhancement)
    await submitForm("/settings/restrictions", { section: "restrictions", allergies: "Milk, peanut", dislikes: "karela" });
    let u3 = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    check("restrictions editor saves allergies and dislikes", u3.allergies === '["milk","peanut"]' && u3.dislikes === '["karela"]');
    await submitForm("/settings/food", { section: "food", dietPattern: "vegan", wellnessGoal: "more_fibre", availableIngredients: "rice, dal" });
    u3 = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    check("food preferences editor saves diet and focus", u3.dietPattern === "vegan" && u3.wellnessGoal === "more_fibre" && u3.availableIngredients === '["rice","dal"]');
    check("food editor leaves allergies untouched", u3.allergies === '["milk","peanut"]');
    await submitForm("/settings/water", { section: "water", waterMl: "3000" });
    const g2 = await prisma.nutritionGoal.findUniqueOrThrow({ where: { userId: user.id } });
    check("water editor saves the daily goal only", g2.waterMl === 3000 && g2.basis === "general_reference");
    const badWater = await submitForm("/settings/water", { section: "water", waterMl: "50" });
    check("water editor validates the range", badWater.text.includes("at least 500 ml") && (await prisma.nutritionGoal.findUniqueOrThrow({ where: { userId: user.id } })).waterMl === 3000);
    await submitForm("/settings/personal", { section: "personal", name: "Renamed Tester", weightFeatures: "on", weightKg: "61.5" });
    u3 = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    check("personal editor saves name and weight", u3.name === "Renamed Tester" && u3.weightKg === 61.5);
    await submitForm("/settings/personal", { section: "personal", name: "Renamed Tester" });
    check("turning weight features off deletes the weight", (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).weightKg === null);
    const settingsHtml = await (await fetch(`${BASE}/settings`, { headers: { cookie } })).text();
    check("settings overview shows saved values", settingsHtml.includes("Renamed Tester") && settingsHtml.includes("Vegan") && settingsHtml.includes("Allergies: milk, peanut"));
    const veganOpts = await call("generateSuggestions", { date, mealType: "dinner" });
    const vegan = await prisma.mealSuggestion.findMany({ where: { userId: user.id, date, mealType: "dinner", status: "pending" }, include: { food: true } });
    check("new diet and allergies apply to suggestions", veganOpts !== null && vegan.every((p) => p.food.diet === "vegan" && !/milk|peanut/.test(p.food.allergens ?? "null")));
    const wrongPw = await submitForm("/settings/security", { current: "not-it", next: "newpass1234", confirm: "newpass1234" });
    check("change password refuses a wrong current password", wrongPw.text.includes("Current password is incorrect"));
    const okPw = await submitForm("/settings/security", { current: "testpass123", next: "newpass1234", confirm: "newpass1234" });
    check("change password succeeds with the right current password", okPw.text.includes("Password changed"));

    // 9. Cross-user isolation on mutations
    const demoItem = await prisma.mealLogItem.findFirstOrThrow({ where: { mealLog: { user: { email: "demo@nutritrack.local" } } } });
    const steal = await call("deleteLogItem", demoItem.id);
    check("cannot delete another user's log item", steal?.ok === false && !!(await prisma.mealLogItem.findUnique({ where: { id: demoItem.id } })));

    // 10. Wrong password
    const saved = cookie;
    cookie = "";
    const wrong = await submitForm("/login", { email, password: "nope-wrong" });
    check("wrong password shows generic error, no session", wrong.text.includes("Email or password is incorrect") && cookie === "");

    // 11. Rate limit: after 5 failures even the right password is refused for this email
    for (let i = 0; i < 4; i++) await submitForm("/login", { email, password: "nope-wrong" });
    const locked = await submitForm("/login", { email, password: "newpass1234" });
    check("login locks after 5 failed attempts", locked.text.includes("Too many failed attempts") && cookie === "");
    cookie = saved;
  } finally {
    // Clean up the throw-away user (same cascade the "Delete account" action relies on).
    const del = await prisma.user.findUnique({ where: { email } });
    if (del) {
      await prisma.user.delete({ where: { id: del.id } });
      const left = await prisma.mealLog.count({ where: { userId: del.id } });
      check("account deletion cascades all personal data", left === 0);
    }
  }

  console.log(`\n${failures === 0 ? "ALL ACTION CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
  process.exitCode = failures ? 1 : 0;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
