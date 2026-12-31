# Vital · Health & Fitness

*(formerly NutriTrack AI; renamed on 22 Dec 2026)*

**An explainable, culturally-aware nutrition and fitness prototype: food and water logging with gap analysis, plus personalised daily workouts.**
BTech/BE final-year project. Specification: [`docs/NutriTrack_SRS.pdf`](docs/NutriTrack_SRS.pdf).

> Vital is a wellness and nutrition-awareness tool, **not a medical device**. It does not diagnose deficiencies, prescribe diets or guarantee allergy safety. Nutrient values are estimates.

## Core innovation: Nutrition Gap analysis

1. **Aggregate** confirmed logs, keeping missing data as *unknown*. Unknown is never treated as zero.
2. **Assess completeness** — which meal slots are logged and how many items have nutrient data. This gives a confidence level of none, low, medium or high.
3. **Gap Radar** compares the logged intake with the *share of the target expected for the meals logged so far*. Gaps are flagged only when the data is adequate, and every flag carries a "not a diagnosis" caveat.
4. The dashboard and Analytics turn this into plain-language guidance: what looks low so far, and the next meal to log.

> **Deviation (Dec 2026, owner decision, session 10):** the Smart Swap meal-suggestion page (`/radar`) and its ranking engine were removed and replaced by a **personalised Workout module** (below). The old suggestion tables stay in the database unused, so no data was dropped. With AI consent on, the optional Assistant can still offer food ideas.

## Personalised workouts (session 10)

`/workout` builds a weekly plan from a short fitness profile (goal, experience, minutes, days, equipment, limitations) and the existing body profile (age, sex, weight, height, goal weight, activity). The rule-based engine (`src/lib/workout/engine.ts`) works in this order:

1. It applies safety filters first: joint limitations, low impact for age 60+, BMI 30+, heart conditions or pregnancy, and beginner difficulty caps.
2. It picks a goal-specific split with rest days and goal-specific sets, reps and rest.
3. It fits warm-up, main block and cool-down to the time available.
4. It raises intensity after two consistent weeks and rebuilds the plan when the profile changes.

People can also follow one of 6 multi-week programs (`/workout/programs`) or, if they want, set up any weekday themselves (`/workout/customize`); safety filters apply to both.

Each of the 85 exercises has its own animated SVG tutorial with instructions, common mistakes and safety notes. The workout player saves every set and finished exercise to SQLite, and `/workout/history` shows streaks, a weekly chart, a calendar heatmap and monthly stats. Calories are always labelled estimates.

> **Deviation from SRS FR-07 (Dec 2026, owner decision):** the per-meal budget filter was removed (before the suggestions themselves were removed in session 10). The `budgetPerMealInr` and `costInr` columns stay in the database unused, so no existing data was dropped.

Both pipelines are deterministic and unit-tested (`src/lib/engine/*`, `src/lib/workout/*`). No AI model produces nutrient values or workout plans.

## Stack (and deviations from the SRS)

| Layer | Choice | Note |
|---|---|---|
| App | **Next.js 15 (App Router) + TypeScript + Tailwind v4**. Mobile-first, installable as a PWA. | The SRS suggested Flutter/Kotlin; the developer chose a web stack. |
| 3D exercise demos | **three.js** (the only new dependency for workouts), loaded on demand by the Workout page and the Home workout card. Falls back to the 2D figure without WebGL. | Not in the SRS. |
| Database | **PostgreSQL via Prisma** (Supabase in production), with migrations in `prisma/migrations`. Supabase is used only as a database: its web API has no access to the tables, and sign-in stays in the app. | Started on local SQLite; moved on 23 Dec 2026. The old migrations are in `prisma/migrations-sqlite`. |
| Auth | Email + password (bcrypt), signed HTTP-only JWT session cookie (`jose`), middleware route protection. Every query is scoped by the signed-in user's ID on the server. | Replaces Postgres row-level security. Access isolation is enforced in the data layer and covered by tests. |
| Catalogue | Bulk import of **USDA FoodData Central** (SR Legacy + FNDDS, public domain CSVs) plus hand-curated Indian/Kerala dishes. Offline: no API calls at runtime. | No API keys. Barcode scanning was removed (Dec 2026, owner decision). |
| Voice / text | Web Speech API → deterministic local matcher (`src/lib/engine/parse.ts`). | No third-party AI is called. |
| Assistant (optional) | `/assistant`: Google Gemini chat (multi-turn) plus 3–5 contextual tips from today's log, via `@google/genai` on the server (`src/lib/ai/`). | Off unless `GEMINI_API_KEY` is set **and** the user turns on AI consent. Sends messages plus a day summary (log, targets, diet, allergies); never name, email or weight. Rate-limited per user. The gap analysis and workout engine stay deterministic and local. |

## Repository

Source: **https://github.com/roshanantony3562/NutriTracker** (default branch `main`). The repository root is this `nutritrack` folder.

```bash
git clone https://github.com/roshanantony3562/NutriTracker.git nutritrack
```

Pushing needs a GitHub personal access token (classic: `repo` scope; fine-grained: *Contents: read and write* on this repository). **Never put a token in any file of this project, in the remote URL or in a commit**. Enter it once when Git asks for a password on the first push; Git Credential Manager (bundled with Git for Windows) keeps it in the operating system's credential store. If a token is ever exposed, revoke it at https://github.com/settings/tokens and create a new one.

What is deliberately **not** in the repository (see `.gitignore`): `.env` (secrets: `AUTH_SECRET`, `GEMINI_API_KEY`, `GMAIL_APP_PASSWORD`), the SQLite database `prisma/*.db` (real accounts and logs), the USDA CSVs, build output and local screenshots. A fresh clone starts from `.env.example` and `npm run setup` below.

## Run it

Requires Node.js 20+ (developed on Node 26).

```bash
cd nutritrack
npm install
cp .env.example .env          # then set AUTH_SECRET and the address of a local PostgreSQL database to a long random string (see comment in the file)
npm run setup                 # apply migrations + generate client + seed demo data
npm run dev                   # http://localhost:3000
```

Production mode: `npm run build && npm run start`. The demo logins below are refused there unless `.env` has `DEMO_LOGINS="true"`, because their passwords are public.
To reset the demo data at any time, run `npm run db:seed`. **This wipes the local database**, including the imported catalogue: run the two import commands below again afterwards.

### Expanded food catalogue (optional, offline after download)

The app works with the seeded catalogue alone. To add the ~12,700-food catalogue:

1. Download two public-domain CSV bundles from https://fdc.nal.usda.gov/download-datasets (no account or key): **SR Legacy** (April 2018, CSV) and **FNDDS** (2021-2023, CSV). Unzip them into `.usda-data/` (git-ignored).
2. `npm run import:usda -- .usda-data` — imports SR Legacy (labelled *Verified source*) and FNDDS survey foods (labelled *Estimate*, recipe-based). Missing nutrients stay unknown (`null`), never 0. Allergen data is unknown for imported foods.
3. `npm run import:catalogue` — adds 84 curated Kerala, South Indian and North Indian dishes (labelled *Estimate*).

Both imports are additive and idempotent (keyed by `Food.sourceId`). They never touch users, logs or existing foods.

### Demo accounts (seeded)

| Role | Email | Password |
|---|---|---|
| User (eggetarian, 7 days of sample logs) | `demo@nutritrack.local` | `demo1234` |
| Admin (catalogue management) | `admin@nutritrack.local` | `admin1234` |

## Tests

| Command | What it covers |
|---|---|
| `npm test` | 80 unit tests: serving conversion, nutrient scaling and multi-item aggregation, unknown-vs-zero handling, recipe calculation, completeness, gap analysis, hard filters (diet, allergy, dislike), day-aware ranking (low protein, energy met, little eaten, no repeats), explanation-matches-score, determinism, search tokenising and ranking, diet/cuisine classification, curated-data integrity, text parsing, weekly insights |
| `npm run smoke` | Needs the app running. 53 end-to-end HTTP checks: auth redirects, tampered tokens, admin guard, every page incl. the 7 settings editors, removed barcode routes (404), regional/multi-word/browse search with paging and source tags, unknown nutrients, parse API, export, **cross-user isolation**, engine acceptance on seeded data |
| `npm run test:actions` | Needs a **production build** running with the fake mail server settings (see `scripts/mail-sink.ts`). 61 checks with a throw-away user: signup → preferences → multi-item meals, duplicate-submit protection, edit/delete one item → dashboard totals, `/radar` gone → workouts (setup, plan respecting a knee limitation, start / set / complete / pause / reload / skip / undo / double tap / finish, history, profile change) → water → goals → every profile editor → change password → isolation (meals and workouts) → lockout → cascade delete |

Security: `npm run test:security` attacks a running production build (92 checks; restart the server afterwards). See [`docs/SECURITY_AUDIT_REPORT.md`](docs/SECURITY_AUDIT_REPORT.md).

See [`docs/TEST_CHECKLIST.md`](docs/TEST_CHECKLIST.md) for the SRS acceptance checklist.

## Feature status

| Feature | Status |
|---|---|
| Sign up / sign in / sign out, onboarding preferences | ✅ Functional |
| Food catalogue: 57 seeded + 84 curated Indian dishes with regional names and household servings, plus ~12,650 USDA foods after import; browse by 22 cuisines/food groups; per-100 g macros in results | ✅ Functional — curated values are **estimates**; see Data |
| Meal logging: several foods per meal in one flow, meal tray with combined totals, edit / delete each item, duplicate-submit protection, repeat yesterday, manual food entry | ✅ Functional |
| Home dashboard: calorie ring, macro bars, meal cards, water, today's workout, "≥" partial totals, unknown ≠ zero | ✅ Functional |
| Editable goals: general reference by default, never changed automatically, refuses < 1000 kcal | ✅ Functional |
| Nutrition gap analysis (dashboard, Analytics) | ✅ Functional |
| Personalised workouts: profile-based weekly plan, 41 animated exercise tutorials, workout player with saved progress, history / streaks / charts | ✅ Functional (session 10) |
| Smart Meal Swap suggestions | ❌ Removed in session 10 (replaced by Workouts) |
| Homemade recipes broken into ingredients and servings | ✅ Functional |
| Report incorrect food entry → admin review; admin catalogue edit / verify; service health (aggregate counts only) | ✅ Functional |
| Water tracking with a user-set goal | ✅ Functional |
| Weekly insights and Goal Coach (suggests only, never applies) | ✅ Functional |
| Privacy: JSON export, delete all logs, delete account (cascade), weight data removed when weight features are off, AI-consent flag | ✅ Functional |
| Profile & settings: overview + separate editors for personal info, goals, food preferences, restrictions & allergies, water, reminders, privacy & data, account security (change password) | ✅ Functional |
| Barcode scanning | ⛔ Removed (Dec 2026, owner decision). Manual food entry replaces it. Previously saved products and their barcodes are kept. |
| Voice / typed meal description → candidate matches → user confirms | ✅ Functional. Matching is deterministic, not AI. Voice depends on browser support. |
| Reminders (meal/water, pause, quiet hours) | ⚠️ Partial (MVP). These are local browser notifications that fire **only while the app is open in a tab**. No push service. |
| Offline | ⚠️ Partial. An offline banner shows and errors are handled, but there is no offline data cache. |
| Optional LLM integration | ⛔ Not implemented. Only the consent flag is stored. The app is fully deterministic by design. |
| Photo-assisted logging | ⛔ Stretch — not implemented |
| Adaptive preference learning | ⚠️ Basic. Accepted categories get a small boost and rejected foods get a penalty. This is explained in the score. |

## Data

`src/data/catalogue.ts` (seeded) and `src/data/catalogue-extra.ts` (curated import) hold the Indian catalogue. Values are **approximate per-100 g estimates**, compiled with reference to typical values in the Indian Food Composition Tables (IFCT 2017, ICMR-NIN) and USDA FoodData Central. Home-style dishes vary widely. Every curated item is marked `verified: false` and shows "Estimate" in the UI. **Check the values against the primary sources** before making academic claims about accuracy; an admin can then mark items verified.

USDA SR Legacy foods are lab-analysed reference data and show "Verified source". USDA FNDDS foods are recipe-based survey estimates and show "Estimate". Diet labels and cuisines for imported foods are inferred from the food name conservatively: when unsure, the diet is "unknown" rather than a guess. Imported foods can be searched and logged. Products saved earlier from barcodes keep their "Open Food Facts (community data, unverified)" label.

## Project structure

```
prisma/schema.prisma        data model (SRS §10: all 14 entities + food reports)
prisma/seed.ts              catalogue, recipe, demo + admin users, sample logs
src/lib/nutrition/          calc (scaling, aggregation), recipe, reference targets, types
src/lib/engine/             gaps (completeness + gap analysis),
                            config (weights/thresholds), mealType, parse, weekly
src/lib/data.ts             server data access (always user-scoped)
src/lib/auth.ts, session.ts, middleware.ts   authentication
src/app/actions/            server actions (validated with zod, ownership-checked)
src/lib/catalogue/          taxonomy (22 browse groups, diet/cuisine inference), search (tokens + ranking)
src/app/api/                search, food detail, parse, export
src/app/(app)/              dashboard, log, workout (+profile, history), water, insights, goals, settings (+7 editors), foods/new, recipes, food, admin
scripts/                    smoke + server-action integration tests, import-usda, import-catalogue
```

## Known limitations

- Nutrient values are estimates, not lab data. Portions are whatever the user confirms.
- The ranking weights are project parameters, **not clinically validated**.
- Imported USDA foods have unknown allergens, no Indian household servings (USDA portions + 100 g only) and US naming.
- The smoke test reads the demo user's latest logged day, because the seed writes sample logs relative to the day it ran.
- New accounts need a 6-digit code sent by email (Gmail, `GMAIL_USER` and `GMAIL_APP_PASSWORD`). Without these settings the code is printed in the terminal in development, and a production server refuses new sign-ups.
- Login is rate limited: 5 failures per email in 15 minutes, plus 20 per IP behind a proxy (`TRUSTED_PROXY_HOPS`) or 100 for all visitors together. These counts are stored in the database, so all server instances share them. The general per-user request limits in the middleware are per instance.
- `npm run db:seed`, `db:migrate` and the HTTP test suites refuse to run unless the database is on this computer, because they wipe or fill it. Apply migrations to production with `npm run db:deploy`.
