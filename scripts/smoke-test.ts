/**
 * End-to-end smoke test against a running server (default http://localhost:3000).
 * Run:  npm run start   (in one terminal)   then   npm run smoke
 * Uses the seeded demo data. Read-only except for one throw-away isolation check user (cleaned up).
 */
import { PrismaClient } from "@prisma/client";
import { signSession } from "../src/lib/session";
import { todayIso } from "../src/lib/dates";
import { getWorkoutProfile } from "../src/lib/workout/data";
import { type WorkoutProfile, generateWeek, weekStartOf } from "../src/lib/workout/engine";
import { getExercise } from "../src/lib/workout/exercises";
import { assertLocalDatabase } from "./local-db";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const prisma = new PrismaClient();
let failures = 0;

function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${!cond && detail ? `  — ${detail}` : ""}`);
  if (!cond) failures++;
}

async function get(path: string, token?: string) {
  const res = await fetch(BASE + path, { headers: token ? { cookie: `nt_session=${token}` } : {}, redirect: "manual" });
  return { status: res.status, location: res.headers.get("location"), text: res.status === 200 ? await res.text() : "" };
}

async function main() {
  assertLocalDatabase("this test (it creates and deletes users)");
  const demo = await prisma.user.findUniqueOrThrow({ where: { email: "demo@nutritrack.local" } });
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@nutritrack.local" } });
  const demoToken = await signSession({ userId: demo.id, role: "user", version: demo.sessionVersion });
  const adminToken = await signSession({ userId: admin.id, role: "admin", version: admin.sessionVersion });

  // --- Auth & access control
  const anon = await get("/dashboard");
  check("unauthenticated page redirects to /login", anon.status === 307 && !!anon.location?.includes("/login"), `${anon.status} ${anon.location}`);
  const anonApi = await get("/api/export");
  check("unauthenticated API returns 401", anonApi.status === 401, String(anonApi.status));
  const forged = await get("/dashboard", demoToken.slice(0, -4) + "AAAA");
  check("tampered session token rejected", forged.status === 307, String(forged.status));
  const userAdmin = await get("/admin", demoToken);
  check("normal user cannot open /admin", userAdmin.status === 307 && !!userAdmin.location?.includes("/dashboard"), `${userAdmin.status}`);
  const adminPage = await get("/admin", adminToken);
  check("admin can open /admin", adminPage.status === 200 && adminPage.text.includes("Catalogue"));
  const userLibrary = await get("/admin/workouts", demoToken);
  check("normal user cannot open /admin/workouts", userLibrary.status === 307 && !!userLibrary.location?.includes("/dashboard"), `${userLibrary.status}`);
  const adminLibrary = await get("/admin/workouts", adminToken);
  check("admin sees every exercise at /admin/workouts", adminLibrary.status === 200 && ["March in place", "Burpees", "Standing quad stretch"].every((n) => adminLibrary.text.includes(n)));

  // --- Pages render with seeded data
  for (const [path, needle] of [
    ["/dashboard", "Water"],
    ["/log", "Log Food"],
    ["/workout/profile?setup=1", "Set up your workouts"],
    ["/workout/customize", "/workout"],
    ["/workout/programs", "/workout"], // the programs, or the setup questions first
    ["/water", "Water"],
    ["/insights", "Nutrition Analytics"],
    ["/goals", "Your Goals"],
    ["/settings", "Privacy &amp; data"],
    ["/settings/personal", "Personal info"],
    ["/settings/food", "Dietary pattern"],
    ["/settings/restrictions", "Declared allergies"],
    ["/settings/water", "Daily water goal"],
    ["/settings/notifications", "Reminders are local browser notifications"],
    ["/settings/privacy", "Export my data"],
    ["/settings/security", "Change password"],
    ["/foods/new", "Enter a food manually"],
    ["/recipes/new", "New homemade recipe"],
  ] as const) {
    const r = await get(path, demoToken);
    check(`GET ${path} renders`, r.status === 200 && r.text.includes(needle), `${r.status}`);
  }
  const unknownSection = await get("/settings/nope", demoToken);
  check("unknown settings section is a 404", unknownSection.status === 404, String(unknownSection.status));

  // Dashboard on the latest day the demo user logged (the seed writes logs relative to the day it ran).
  const lastLog = await prisma.mealLog.findFirstOrThrow({ where: { userId: demo.id, items: { some: {} } }, orderBy: { date: "desc" }, include: { items: true } });
  const dash = await get(`/dashboard?date=${lastLog.date}`, demoToken);
  check(`dashboard shows a logged item (${lastLog.items[0].foodName}) on ${lastLog.date}`, dash.text.includes(lastLog.items[0].foodName.replace(/&/g, "&amp;")));
  check("dashboard distinguishes unlogged meals from zero", (await get("/dashboard?date=2020-01-01", demoToken)).text.includes("Not logged"));
  check("dashboard has no per-meal budget", !dash.text.includes("budget"));

  // --- Barcode scanning is removed; manual entry stays
  check("/scan page removed (404)", (await get("/scan", demoToken)).status === 404);
  check("/api/barcode removed (404)", (await get("/api/barcode/8901058000290", demoToken)).status === 404);
  const logPage = await get("/log", demoToken);
  check("Log Food has no barcode button but keeps manual entry", !/barcode/i.test(logPage.text) && logPage.text.includes("Enter a food manually"));

  // --- Search with regional aliases
  const search = async (q: string) =>
    (await (await fetch(`${BASE}/api/foods/search?q=${encodeURIComponent(q)}`, { headers: { cookie: `nt_session=${demoToken}` } })).json()) as {
      results: { name: string; sourceTag: string }[];
    };
  check("search 'chaya' (Malayalam) finds tea", (await search("chaya")).results.some((r) => r.name.startsWith("Tea")));
  check("search 'meen' finds fish curry", (await search("meen")).results.some((r) => r.name.includes("fish curry")));
  check("search 'kappa' finds tapioca", (await search("kappa")).results.some((r) => r.name.includes("Kappa")));

  // --- Expanded catalogue + search
  const total = await prisma.food.count({ where: { createdById: null } });
  check("catalogue has thousands of foods (USDA import + curated)", total > 5000, String(total));
  check("search 'sushi' finds a Japanese dish", (await search("sushi")).results.some((r) => /sushi/i.test(r.name)));
  check("search 'idiyappam' finds the curated Kerala dish first", (await search("idiyappam")).results[0]?.name.startsWith("Idiyappam"));
  check("search 'noolappam' (regional name) finds idiyappam", (await search("noolappam")).results.some((r) => r.name.startsWith("Idiyappam")));
  check("multi-word 'chicken curry' ranks name matches for both words first", (await search("chicken curry")).results.slice(0, 3).every((r) => /chicken/i.test(r.name) && /curry/i.test(r.name)));
  for (const [typed, expected] of [["Bryani", /biryani/i], ["Biriyani", /biryani/i], ["Chiken", /chicken/i], ["Porotta", /parotta/i], ["Idly", /^idli/i], ["Dosai", /dosa/i], ["Chapathi", /chapat/i], ["Fried Rice", /rice/i]] as const) {
    const found = (await search(typed)).results;
    check(`search '${typed}' finds the food whatever the spelling`, found.length > 0 && expected.test(found[0].name), found[0]?.name);
  }
  check("a misspelt search offers the right spelling", ((await search("bryani")) as unknown as { didYouMean: string[] }).didYouMean[0] === "biryani");
  check("a search for something that is not food finds nothing", (await search("xyzabc")).results.length === 0);
  const handPicked = new Set((await prisma.food.findMany({ where: { OR: [{ sourceId: null }, { sourceId: { startsWith: "curated:" } }], createdById: null }, select: { name: true } })).map((f) => f.name));
  check("plain 'rice' ranks hand-curated dishes above bulk imports (≥ 2 of top 5)", (await search("rice")).results.slice(0, 5).filter((r) => handPicked.has(r.name)).length >= 2);
  const browse = async (group: string, q = "") =>
    (await (await fetch(`${BASE}/api/foods/search?group=${group}&q=${encodeURIComponent(q)}`, { headers: { cookie: `nt_session=${demoToken}` } })).json()) as {
      results: { name: string; region: string | null; category: string; sourceTag: string; per100: { energyKcal: number | null } | null; defaultServing: unknown }[];
      hasMore: boolean;
    };
  const kerala = await browse("kerala");
  check("browse 'Kerala' returns only Kerala dishes", kerala.results.length > 10 && kerala.results.every((r) => r.region === "kerala"));
  const italian = await browse("italian");
  check("browse 'Italian' returns Italian foods with paging", italian.results.length === 30 && italian.hasMore && italian.results.every((r) => r.region === "italian"));
  const fruit = await browse("fruits", "mango");
  check("browse 'Fruits' + 'mango' stays in the fruit group", fruit.results.length > 0 && fruit.results.every((r) => r.category === "fruit"));
  check("every result has per-100 data and a default serving", italian.results.every((r) => r.per100 !== null && r.defaultServing !== null));
  check("results carry a source tag (verified source vs estimate)", (await search("banana")).results.some((r) => r.sourceTag === "Verified source") && kerala.results.every((r) => r.sourceTag === "Estimate"));
  const usdaUnknownFibre = await prisma.foodNutrient.findFirst({ where: { fibreG: null, food: { sourceId: { startsWith: "usda" } } } });
  check("imported foods keep unknown nutrients as null (not 0)", usdaUnknownFibre !== null);

  // --- Food detail + unknown vs zero
  const fishFry = await prisma.food.findFirstOrThrow({ where: { name: "Fish fry (mackerel)" } });
  const fd = (await (await fetch(`${BASE}/api/foods/${fishFry.id}`, { headers: { cookie: `nt_session=${demoToken}` } })).json()) as {
    per: Record<string, number | null>;
  };
  check("unknown calcium stays null (not 0)", fd.per.calciumMg === null && fd.per.proteinG === 20);

  // --- Parse (voice/text) endpoint
  const parsed = (await (
    await fetch(`${BASE}/api/parse`, {
      method: "POST",
      headers: { cookie: `nt_session=${demoToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: "2 idli and sambar" }),
    })
  ).json()) as { phrases: { quantity: number; matches: { name: string }[] }[] };
  check("parse '2 idli and sambar'", parsed.phrases[0]?.quantity === 2 && parsed.phrases[0].matches[0]?.name === "Idli" && parsed.phrases[1].matches[0]?.name === "Sambar");


  // --- Export
  const exp = await fetch(`${BASE}/api/export`, { headers: { cookie: `nt_session=${demoToken}` } });
  const expJson = (await exp.json()) as { user: { email: string }; mealLogs: unknown[] };
  check("export returns own data", exp.status === 200 && expJson.user.email === demo.email && expJson.mealLogs.length > 0);

  // --- Isolation: another user's private food is invisible to demo
  const other = await prisma.user.create({ data: { email: `smoke-${Date.now()}@test.local`, passwordHash: "x" } });
  try {
    const priv = await prisma.food.create({
      data: { name: "Smoke private recipe", category: "recipe", kind: "recipe", diet: "vegan", source: "test", createdById: other.id },
    });
    const leak = await get(`/api/foods/${priv.id}`, demoToken);
    check("user cannot read another user's private food", leak.status === 404, String(leak.status));
    check("private food not in other users' search", !(await search("Smoke private")).results.length);
    const otherToken = await signSession({ userId: other.id, role: "user" });
    const otherExport = (await (await fetch(`${BASE}/api/export`, { headers: { cookie: `nt_session=${otherToken}` } })).json()) as { mealLogs: unknown[] };
    check("another user's export contains none of demo's logs", otherExport.mealLogs.length === 0);
  } finally {
    await prisma.user.delete({ where: { id: other.id } });
  }

  {
    // --- Suggestions page removed, Workout in its place
    const radar = await get("/radar", demoToken);
    check("old /radar suggestions page is gone (404)", radar.status === 404, String(radar.status));
    const dash = await get("/dashboard", demoToken);
    check("navigation shows Workout and no Suggestions link", dash.text.includes('href="/workout"') && !dash.text.includes('href="/radar"'));

    // --- Workout engine on the demo user's real body data (read-only: plans are generated in memory)
    const today = todayIso();
    const base: WorkoutProfile = (await getWorkoutProfile(demo.id)) ?? {
      fitnessGoal: "general_fitness", experience: "beginner", minutesPerSession: 20, daysPerWeek: 3, equipment: [], limitations: [],
      age: null, sex: null, weightKg: demo.weightKg, heightCm: null, goalWeightKg: null, activityLevel: null, specialNeeds: false,
    };
    const ws = weekStartOf(today);
    const a = generateWeek({ ...base, fitnessGoal: "weight_loss", experience: "beginner", minutesPerSession: 20 }, ws, demo.id);
    const b = generateWeek({ ...base, fitnessGoal: "muscle_building", experience: "intermediate", minutesPerSession: 45, daysPerWeek: 4, equipment: ["dumbbells"] }, ws, demo.id);
    const sig = (w: typeof a) => w.days.map((d) => d.exercises.map((x) => x.slug).join(",")).join("|");
    check("different goals produce different plans", sig(a) !== sig(b));
    check("every week has rest days", a.days.some((d) => d.kind === "rest") && b.days.some((d) => d.kind === "rest"));
    check("every planned exercise exists in the library", [...a.days, ...b.days].every((d) => d.exercises.every((x) => !!getExercise(x.slug))));
    const knee = generateWeek({ ...base, limitations: ["knee", "no_jumping"] }, ws, demo.id);
    check("limitations respected (knee, no jumping)", knee.days.every((d) => d.exercises.every((x) => { const e = getExercise(x.slug)!; return !e.stress.includes("knee") && e.impact !== "high"; })));
  }

  console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
  process.exitCode = failures ? 1 : 0;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
