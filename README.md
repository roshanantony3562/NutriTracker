# NutriTrack AI

**An explainable, culturally-aware nutrition decision-support prototype that converts user-confirmed food logs into practical meal alternatives.**
BTech/BE final-year project. Specification: [`docs/NutriTrack_SRS.pdf`](docs/NutriTrack_SRS.pdf).

> NutriTrack is a wellness and nutrition-awareness tool, **not a medical device**. It does not diagnose deficiencies, prescribe diets or guarantee allergy safety. Nutrient values are estimates.

## Core innovation: Nutrition Gap → Smart Swap

1. **Aggregate** confirmed logs, keeping missing data as *unknown*. Unknown is never treated as zero.
2. **Assess completeness** — which meal slots are logged and how many items have nutrient data. This gives a confidence level of none, low, medium or high.
3. **Gap Radar** compares the logged intake with the *share of the target expected for the meals logged so far*. Gaps are flagged only when the data is adequate, and every flag carries a "not a diagnosis" caveat.
4. **Smart Swap** works in three steps:
   - It applies hard filters: diet pattern, dislikes and declared allergies. Allergies are handled conservatively: items with unknown allergen data are excluded.
   - It reads the **actual day's log** and picks a plan: fill flagged gaps (e.g. low protein → protein-rich dinner); when energy is already met, rank lighter fibre-rich options; when little has been eaten, rank balanced meals that fit the energy share left for this meal. Foods already eaten today go last.
   - It ranks the remaining options by Goal contribution 45%, Preference 30%, Practicality 15% and Variety 10%.
   - It returns a score breakdown, a one-line "why" and a plain-language explanation built from the same factors, so the explanation always matches the score.
5. The user can **Log This Meal** (straight into the log), **Add to Meal Plan**, open **Show Alternatives**, or **reject with a reason**, which records feedback and re-ranks. "I ate this" moves a planned option into the log.

> **Deviation from SRS FR-07 (Dec 2026, owner decision):** the per-meal budget filter and the 20% budget weight were removed. The weights were redistributed as above. The `budgetPerMealInr` and `costInr` columns stay in the database unused, so no existing data was dropped.

The pipeline is deterministic and unit-tested (`src/lib/engine/*`). No AI model produces nutrient values.

## Stack (and deviations from the SRS)

| Layer | Choice | Note |
|---|---|---|
| App | **Next.js 15 (App Router) + TypeScript + Tailwind v4**. Mobile-first, installable as a PWA. | The SRS suggested Flutter/Kotlin; the developer chose a web stack. |
| Database | **SQLite via Prisma** (local file `prisma/dev.db`), with migrations in `prisma/migrations`. | The SRS suggested Supabase/Firebase; the developer chose a fully local setup. |
| Auth | Email + password (bcrypt), signed HTTP-only JWT session cookie (`jose`), middleware route protection. Every query is scoped by the signed-in user's ID on the server. | Replaces Postgres row-level security. Access isolation is enforced in the data layer and covered by tests. |
| Catalogue | Bulk import of **USDA FoodData Central** (SR Legacy + FNDDS, public domain CSVs) plus hand-curated Indian/Kerala dishes. Offline: no API calls at runtime. | No API keys. Barcode scanning was removed (Dec 2026, owner decision). |
| Voice / text | Web Speech API → deterministic local matcher (`src/lib/engine/parse.ts`). | No third-party AI is called. |
| Assistant (optional) | `/assistant`: Google Gemini chat (multi-turn) plus 3–5 contextual tips from today's log, via `@google/genai` on the server (`src/lib/ai/`). | Off unless `GEMINI_API_KEY` is set **and** the user turns on AI consent. Sends messages plus a day summary (log, targets, diet, allergies); never name, email or weight. Rate-limited per user. The Gap → Swap pipeline above stays deterministic and local. |

## Repository

Source: **https://github.com/roshanantony3562/NutriTracker** (default branch `main`). The repository root is this `nutritrack` folder.

```bash
git clone https://github.com/roshanantony3562/NutriTracker.git nutritrack
```

Pushing needs a GitHub personal access token (classic: `repo` scope; fine-grained: *Contents: read and write* on this repository). **Never put a token in any file of this project, in the remote URL or in a commit**. Enter it once when Git asks for a password on the first push; Git Credential Manager (bundled with Git for Windows) keeps it in the operating system's credential store. If a token is ever exposed, revoke it at https://github.com/settings/tokens and create a new one.

What is deliberately **not** in the repository (see `.gitignore`): `.env` (secrets: `AUTH_SECRET`, `GEMINI_API_KEY`), the SQLite database `prisma/*.db` (real accounts and logs), the USDA CSVs, build output and local screenshots. A fresh clone starts from `.env.example` and `npm run setup` below.

## Run it

Requires Node.js 20+ (developed on Node 26).

```bash
cd nutritrack
npm install
cp .env.example .env          # then set AUTH_SECRET to a long random string (see comment in the file)
npm run setup                 # apply migrations + generate client + seed demo data
npm run dev                   # http://localhost:3000
```

Production mode: `npm run build && npm run start`.
To reset the demo data at any time, run `npm run db:seed`. **This wipes the local database**, including the imported catalogue: run the two import commands below again afterwards.

### Expanded food catalogue (optional, offline after download)

The app works with the seeded catalogue alone. To add the ~12,700-food catalogue:

1. Download two public-domain CSV bundles from https://fdc.nal.usda.gov/download-datasets (no account or key): **SR Legacy** (April 2018, CSV) and **FNDDS** (2021-2023, CSV). Unzip them into `.usda-data/` (git-ignored).
2. `npm run import:usda -- .usda-data` — imports SR Legacy (labelled *Verified source*) and FNDDS survey foods (labelled *Estimate*, recipe-based). Missing nutrients stay unknown (`null`), never 0. Allergen data is unknown for imported foods, and they are never meal-suggestion candidates.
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
| `npm run test:actions` | Needs a **production build** running. 54 checks with a throw-away user: signup → preferences → multi-item meals, duplicate-submit protection, edit/delete one item → dashboard totals → Gap Radar → suggestions (allergy/diet filters, Log This Meal with double-tap guard, no repeat of today's food) → water → goals → every profile editor → change password → isolation → lockout → cascade delete |

See [`docs/TEST_CHECKLIST.md`](docs/TEST_CHECKLIST.md) for the SRS acceptance checklist.

## Feature status

| Feature | Status |
|---|---|
| Sign up / sign in / sign out, onboarding preferences | ✅ Functional |
| Food catalogue: 57 seeded + 84 curated Indian dishes with regional names and household servings, plus ~12,650 USDA foods after import; browse by 22 cuisines/food groups; per-100 g macros in results | ✅ Functional — curated values are **estimates**; see Data |
| Meal logging: several foods per meal in one flow, meal tray with combined totals, edit / delete each item, duplicate-submit protection, repeat yesterday, manual food entry | ✅ Functional |
| Home dashboard: calorie ring, macro bars, meal cards, water, next suggested meal, "≥" partial totals, unknown ≠ zero | ✅ Functional |
| Editable goals: general reference by default, never changed automatically, refuses < 1000 kcal | ✅ Functional |
| Nutrition Gap Radar | ✅ Functional |
| Smart Meal Swap: score breakdown, explanations, excluded list, accept / reject / alternative, plan → log | ✅ Functional |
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

USDA SR Legacy foods are lab-analysed reference data and show "Verified source". USDA FNDDS foods are recipe-based survey estimates and show "Estimate". Diet labels and cuisines for imported foods are inferred from the food name conservatively: when unsure, the diet is "unknown" rather than a guess. Imported foods can be searched and logged but are never offered as meal suggestions. Products saved earlier from barcodes keep their "Open Food Facts (community data, unverified)" label.

## Project structure

```
prisma/schema.prisma        data model (SRS §10: all 14 entities + food reports)
prisma/seed.ts              catalogue, recipe, demo + admin users, sample logs
src/lib/nutrition/          calc (scaling, aggregation), recipe, reference targets, types
src/lib/engine/             gaps (completeness + radar), swap (filters + ranking + explanations),
                            config (weights/thresholds), mealType, parse, weekly
src/lib/data.ts             server data access (always user-scoped)
src/lib/auth.ts, session.ts, middleware.ts   authentication
src/app/actions/            server actions (validated with zod, ownership-checked)
src/lib/catalogue/          taxonomy (22 browse groups, diet/cuisine inference), search (tokens + ranking)
src/app/api/                search, food detail, parse, export
src/app/(app)/              dashboard, log, radar, water, insights, goals, settings (+7 editors), foods/new, recipes, food, admin
scripts/                    smoke + server-action integration tests, import-usda, import-catalogue
```

## Known limitations

- Nutrient values are estimates, not lab data. Portions are whatever the user confirms.
- The ranking weights are project parameters, **not clinically validated**.
- Imported USDA foods have unknown allergens, no Indian household servings (USDA portions + 100 g only) and US naming.
- The smoke test reads the demo user's latest logged day, because the seed writes sample logs relative to the day it ran.
- Login is rate limited in memory: 5 failures per email or 20 per IP in 15 minutes. The counts reset when the server restarts; move them to the database or Redis before running more than one instance.
- SQLite suits a single-machine demo. Move to PostgreSQL for multi-user deployment by changing the Prisma `provider`.
