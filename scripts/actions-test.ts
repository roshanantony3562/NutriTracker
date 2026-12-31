/**
 * Server-action integration test against a running PRODUCTION build (`npm run build && npm run start`).
 * Exercises the full demo workflow with a throw-away user, then deletes it:
 * signup → preferences → log meals → edit/delete → dashboard → workouts (setup → plan → track → pause → finish)
 * → water → cross-user isolation → wrong-password login → login rate limit → account deletion.
 * Run: npm run test:actions
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { todayIso } from "../src/lib/dates";
import { assertLocalDatabase } from "./local-db";
import { startMailSink } from "./mail-sink";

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

/** Drop React's text-node separators so rendered text can be matched as plain strings. */
const strip = (html: string) => html.replace(/<!-- -->/g, "");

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
  const html = strip(await (await fetch(BASE + page, { headers: { cookie } })).text());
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
  for (const set of res.headers.getSetCookie()) if (/^nt_(session|signup)=[^;]/.test(set)) cookie = set.split(";")[0];
  return { status: res.status, location: res.headers.get("location"), text: res.status === 200 ? await res.text() : "" };
}

async function main() {
  assertLocalDatabase("this test (it creates and deletes users)");
  const email = `action-test-${Date.now()}@test.local`;
  const date = todayIso();

  // 1. Sign up (form)
  const inbox = await startMailSink();
  await submitForm("/signup", { email, password: "testpass123", name: "Action Test" });
  const code = inbox.code(email);
  check("signup emails a code and creates no account yet", !!code && cookie.startsWith("nt_signup=") && !(await prisma.user.findUnique({ where: { email } })));
  const su = await submitForm("/signup/verify", { code: code ?? "" });
  const user = await prisma.user.findUnique({ where: { email }, include: { goal: true } });
  check("the right code creates user, hashes password, sets session", !!user && user.passwordHash !== "testpass123" && cookie.startsWith("nt_session="), `${su.status}`);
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
    const logHtml = strip(await (await fetch(`${BASE}/log?meal=breakfast&date=${date}`, { headers: { cookie } })).text());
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

    // 5. Dashboard renders with the new data
    const dash = strip(await (await fetch(`${BASE}/dashboard`, { headers: { cookie } })).text());
    const dayKcal = (await prisma.mealLogItem.findMany({ where: { mealLog: { userId: user.id, date } } })).reduce((s, i) => s + (i.energyKcal ?? 0), 0);
    check("dashboard shows the updated day total", dash.includes(`${Math.round(dayKcal)} of `) && dash.includes("kcal eaten"), String(Math.round(dayKcal)));
    check("dashboard meal tiles show 2 of 4 logged", dash.includes("2 of 4 logged"));
    check("dashboard has no budget wording", !dash.includes("budget"));
    check("old suggestions page is gone", (await fetch(`${BASE}/radar`, { headers: { cookie } })).status === 404);
    check("navigation links to Workout, not Suggestions", dash.includes('href="/workout"') && !dash.includes('href="/radar"'));

    {
      // 6. Personalised workouts: setup → plan → track → pause/resume → finish
      const noProfile = await fetch(`${BASE}/workout`, { headers: { cookie }, redirect: "manual" });
      // The (app) layout streams (loading.tsx), so redirect() arrives as a 307 or as an in-page redirect.
      const npBody = noProfile.status === 200 ? await noProfile.text() : "";
      check("workout page asks for setup first", (noProfile.status === 307 && !!noProfile.headers.get("location")?.includes("/workout/profile")) || npBody.includes("/workout/profile?setup=1"), String(noProfile.status));
      const bad = await submitForm("/workout/profile?setup=1", { fitnessGoal: "fly", experience: "beginner", minutesPerSession: "20", daysPerWeek: "3" });
      check("fitness profile validates the goal", !(await prisma.fitnessProfile.findUnique({ where: { userId: user.id } })), String(bad.status));
      await submitForm("/workout/profile?setup=1", { fitnessGoal: "weight_loss", experience: "beginner", minutesPerSession: "20", daysPerWeek: "6", limitations: "knee" });
      const fp = await prisma.fitnessProfile.findUnique({ where: { userId: user.id } });
      check("fitness profile saved", fp?.fitnessGoal === "weight_loss" && fp.limitations === '["knee"]', JSON.stringify(fp));
      const plan = await prisma.workoutPlan.findFirst({ where: { userId: user.id, status: "active" }, include: { sessions: { include: { exercises: true } } } });
      check("a plan is generated for the rest of this week", !!plan && plan.sessions.some((x) => x.date === date), String(plan?.sessions.length));
      const items = plan?.sessions.flatMap((x) => x.exercises) ?? [];
      const { getExercise } = await import("../src/lib/workout/exercises");
      check("beginner plan stays at beginner difficulty", items.length > 0 && items.every((i) => (getExercise(i.exerciseId)?.difficulty ?? 9) <= 1));
      check("knee-stressing exercises excluded", items.every((i) => !getExercise(i.exerciseId)?.stress.includes("knee")));
      check("beginner capped at 4 training days", (plan?.sessions.filter((x) => x.kind === "workout").length ?? 0) <= 4);
      // 6b. Programs: start, switch, leave
      const active = () => prisma.workoutPlan.findFirstOrThrow({ where: { userId: user.id, status: "active" }, include: { sessions: { include: { exercises: true } } } });
      const badProgram = await call("startProgram", "no-such-program");
      check("unknown program refused", badProgram?.ok === false && !(await prisma.workoutProgram.findUnique({ where: { userId: user.id } })));
      const started = await call("startProgram", "low-impact");
      const onProgram = await active();
      check("starting a program rebuilds the plan from it", started?.ok === true && onProgram.id !== plan?.id && onProgram.notes.includes("Low Impact, week 1 of 6"), onProgram.notes.slice(0, 120));
      check("the program keeps limitations and has no jumping", onProgram.sessions.flatMap((x) => x.exercises).every((i) => !getExercise(i.exerciseId)?.stress.includes("knee") && getExercise(i.exerciseId)?.impact === "low"));
      const progHtml = strip(await (await fetch(`${BASE}/workout/programs`, { headers: { cookie } })).text());
      check("programs page shows every program and the current week", ["Beginner Full Body", "Fat Loss", "Muscle Building", "Strength", "Core &amp; Mobility", "You&#x27;re in week 1 of 6"].every((n) => progHtml.includes(n)));
      await call("startProgram", "core-mobility");
      check("switching keeps one program per person", (await prisma.workoutProgram.findMany({ where: { userId: user.id } })).map((x) => x.slug).join() === "core-mobility");
      await call("leaveProgram");
      check("leaving goes back to the automatic plan", !(await prisma.workoutProgram.findUnique({ where: { userId: user.id } })) && (await active()).fingerprint === plan?.fingerprint);

      // 6c. Customizing: change today and one more day, refuse unsafe input, undo
      const wd = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
      const custom = (o = {}, x = {}) => ({ weekday: wd, day: { weekday: wd, kind: "workout", title: "Test day", items: [{ slug: "push-up", phase: "main", sets: 4, reps: 9, durationSec: null, restSec: 45, ...x }], ...o } });
      const customRows = () => prisma.workoutCustomDay.count({ where: { userId: user.id } });
      const refused = await Promise.all([call("saveCustomDays", [custom({}, { slug: "bodyweight-squat" })]), call("saveCustomDays", [custom({ items: [] })]), call("saveCustomDays", [custom({}, { sets: 50 })]), call("saveCustomDays", "x")]);
      check("customizing refuses unsuitable, empty and out-of-range days", refused.every((r) => r?.ok === false) && (await customRows()) === 0, JSON.stringify(refused));
      const savedDay = await call("saveCustomDays", [custom()]);
      const mine = await prisma.workoutSession.findUniqueOrThrow({ where: { userId_date: { userId: user.id, date } }, include: { exercises: true } });
      check("a customized day becomes today's workout", savedDay?.ok === true && mine.title === "Test day" && mine.exercises.length === 1 && mine.exercises[0].sets === 4 && mine.exercises[0].reps === 9, JSON.stringify(savedDay));
      const editHtml = strip(await (await fetch(`${BASE}/workout/customize`, { headers: { cookie } })).text());
      check("customize page and workout page show the change", editHtml.includes('value="Test day"') && strip(await (await fetch(`${BASE}/workout`, { headers: { cookie } })).text()).includes("Set by you:"));
      const exported = await (await fetch(`${BASE}/api/export`, { headers: { cookie } })).text();
      check("data export includes customized days", exported.includes("Test day") && exported.includes("workoutCustomDays"));
      const cleared = await call("saveCustomDays", [{ weekday: wd, day: null }]);
      check("a customized day goes back to automatic", cleared?.ok === true && (await customRows()) === 0 && (await active()).fingerprint === plan?.fingerprint);

      const today = await prisma.workoutSession.findUniqueOrThrow({ where: { userId_date: { userId: user.id, date } }, include: { exercises: { orderBy: { position: "asc" } } } });
      const wkHtml = strip(await (await fetch(`${BASE}/workout`, { headers: { cookie } })).text());
      check("workout page renders today's session", wkHtml.includes(today.title.replace(/&/g, "&amp;")) || today.kind === "rest", today.title);
      const [e1, e2] = today.exercises;
      await call("startWorkout", today.id);
      let s1 = await prisma.workoutSession.findUniqueOrThrow({ where: { id: today.id } });
      check("start sets the session running", s1.status === "in_progress" && !!s1.lastResumedAt, s1.status);
      await call("logSet", { itemId: e1.id, setsDone: 1 });
      check("a finished set is saved", (await prisma.workoutExercise.findUniqueOrThrow({ where: { id: e1.id } })).setsDone >= 1);
      const c1 = await call("completeExercise", { itemId: e1.id, repsDone: 7, secondsDone: 95 });
      const d1 = await prisma.workoutExercise.findUniqueOrThrow({ where: { id: e1.id } });
      check("completing an exercise saves status and time", c1?.ok === true && d1.status === "done" && d1.secondsDone === 95, JSON.stringify(c1));
      await call("pauseWorkout", today.id);
      s1 = await prisma.workoutSession.findUniqueOrThrow({ where: { id: today.id } });
      check("pause stops the timer and keeps progress", s1.status === "paused" && s1.lastResumedAt === null, s1.status);
      const wkAgain = strip(await (await fetch(`${BASE}/workout`, { headers: { cookie } })).text());
      check("progress survives a reload", wkAgain.includes("Resume") , "no Resume in page");
      await call("startWorkout", today.id);
      await call("skipExercise", e2.id);
      check("skip marks the exercise skipped", (await prisma.workoutExercise.findUniqueOrThrow({ where: { id: e2.id } })).status === "skipped");
      await call("undoExercise", e2.id);
      check("undo restores it", (await prisma.workoutExercise.findUniqueOrThrow({ where: { id: e2.id } })).status === "pending");
      const dup = await Promise.all([call("completeExercise", { itemId: e2.id }), call("completeExercise", { itemId: e2.id })]);
      check("double tap credits the exercise once", dup.filter((r) => r?.ok === true).length >= 1 && (await prisma.workoutExercise.count({ where: { id: e2.id, status: "done" } })) === 1);
      await call("finishWorkout", today.id);
      s1 = await prisma.workoutSession.findUniqueOrThrow({ where: { id: today.id } });
      check("finish completes the session", s1.status === "completed" && !!s1.completedAt && s1.lastResumedAt === null, s1.status);
      const hist = strip(await (await fetch(`${BASE}/workout/history`, { headers: { cookie } })).text());
      check("history lists the day", hist.includes("Daily records") && hist.includes(`2/${today.exercises.length} exercises`));
      // Changing the profile rebuilds untouched future days but keeps today's started session.
      await submitForm("/workout/profile", { fitnessGoal: "endurance", experience: "intermediate", minutesPerSession: "30", daysPerWeek: "3" });
      const keptToday = await prisma.workoutSession.findUnique({ where: { id: today.id } });
      const newPlan = await prisma.workoutPlan.findFirst({ where: { userId: user.id, status: "active" } });
      check("profile change supersedes the plan and keeps started days", !!keptToday && !!newPlan && newPlan.id !== plan?.id);
    }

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
    check("personal editor saves name and the weight-features switch", u3.name === "Renamed Tester" && u3.weightFeatures);
    await submitForm("/settings/personal", { section: "personal", name: "Renamed Tester" });
    check("turning weight features off deletes the weight", (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).weightKg === null);
    const settingsHtml = strip(await (await fetch(`${BASE}/settings`, { headers: { cookie } })).text());
    check("settings overview shows saved values", settingsHtml.includes("Renamed Tester") && settingsHtml.includes("Vegan") && settingsHtml.includes("Allergies: milk, peanut"));
    const wrongPw = await submitForm("/settings/security", { current: "not-it", next: "newpass1234", confirm: "newpass1234" });
    check("change password refuses a wrong current password", wrongPw.text.includes("Current password is incorrect"));
    const okPw = await submitForm("/settings/security", { current: "testpass123", next: "newpass1234", confirm: "newpass1234" });
    check("change password succeeds with the right current password", okPw.text.includes("Password changed"));

    // 9. Cross-user isolation on mutations
    const stranger = await prisma.user.create({ data: { email: `stranger-${Date.now()}@test.local`, passwordHash: "x" } });
    try {
      const sp = await prisma.workoutPlan.create({ data: { userId: stranger.id, weekStart: date, fingerprint: "x", profile: "{}" } });
      const ss = await prisma.workoutSession.create({
        data: {
          userId: stranger.id, planId: sp.id, date, kind: "workout", focus: "full_body", title: "Theirs", intensity: "low", estMinutes: 10, estKcal: 50,
          exercises: { create: [{ exerciseId: "push-up", position: 0, phase: "main", sets: 1, reps: 5, restSec: 30, estSec: 60, estKcal: 5 }] },
        },
        include: { exercises: true },
      });
      const r1 = await call("completeExercise", { itemId: ss.exercises[0].id });
      const r2 = await call("startWorkout", ss.id);
      const after = await prisma.workoutSession.findUniqueOrThrow({ where: { id: ss.id }, include: { exercises: true } });
      check("cannot track another user's workout", r1?.ok === false && r2?.ok === false && after.status === "planned" && after.exercises[0].status === "pending", JSON.stringify([r1, r2]));
    } finally {
      await prisma.user.delete({ where: { id: stranger.id } });
    }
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
      const left = (await prisma.mealLog.count({ where: { userId: del.id } })) + (await prisma.workoutSession.count({ where: { userId: del.id } })) + (await prisma.fitnessProfile.count({ where: { userId: del.id } }));
      check("account deletion cascades all personal data (meals and workouts)", left === 0);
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
