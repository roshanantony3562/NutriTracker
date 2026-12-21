# NutriTrack AI — Work History

**Last updated:** 21 December 2026 (session 8)
**Source spec:** `docs/NutriTrack_SRS.pdf` (Innovative Concept + SRS + Claude Code master prompt)
**Repository:** https://github.com/roshanantony3562/NutriTracker (branch `main`; see README "Repository")
**Current state:** a working Next.js 15 + local SQLite prototype with the "Spice market" mobile-first UI (vibrant food-group colours, real food photos, aubergine shell; see `DESIGN.md`). It has personalised nutrition targets (Mifflin-St Jeor), weight tracking, a personal water goal and profile photos. Session 8 added an **optional Google Gemini assistant** (`/assistant`: multi-turn chat + 3–5 contextual tips) in its own light-blue "aqua" glass theme, and put the project on GitHub. Latest checks (session 8):
- TypeScript and ESLint: clean
- 101 unit tests (vitest): all pass
- Production build (`.next-verify`): passes
- Live Gemini calls through the app's own code (demo account): chat, chat memory and tips all work
- Not re-run since session 6: `npm run test:actions` and `npm run smoke` (see §6)

---

## 1. At a glance

| Area | Current state |
|---|---|
| Framework | Next.js 15.5 (App Router), React 19, TypeScript, Tailwind v4 |
| Data | SQLite + Prisma 6 (local only, no Supabase or cloud services) |
| Auth | Custom: bcrypt hashes, HS256 JWT in the HTTP-only `nt_session` cookie (`jose`) carrying a session version (a password change signs out other devices), middleware route guard, login rate limiting. Plain email + password (Gmail verification was tried and removed in session 7) |
| Engine | Deterministic, unit-tested: Nutrition Gap Radar + day-aware meal suggestions with 4-factor explanations (budget removed in session 6) |
| UI | "Spice market" design (`DESIGN.md`): Plus Jakarta Sans, #F8F7F4 ground, #D9472B accent, aubergine sidebar / bottom bar, food photos, a distinct card composition per purpose (meal cards, calorie ring, macro rings, filling water glass, …) |
| Personalisation | Body profile + weight history (`/body`, `/weight`); targets from Mifflin-St Jeor with safety floors; personal water goal (30 ml/kg + activity); profile photo |
| Catalogue | 12,794 foods in the DB: 57 seeded + 84 curated Indian foods (estimates) + 12,651 imported USDA foods (SR Legacy = verified source, FNDDS = estimate); 22 browse groups |
| AI assistant | Optional, `/assistant` (session 8): Google Gemini via `@google/genai` on the server, default model `gemini-3.5-flash-lite`. Off without `GEMINI_API_KEY`; per user, only after AI consent. The Gap → Swap engine stays local and deterministic |
| Source control | Git repo pushed to GitHub (session 8). Secrets, the database and screenshots are git-ignored |

## 2. Decisions made by the user

| Decision | Choice |
|---|---|
| App framework | **Next.js** (mobile-first web app / PWA) instead of the SRS's Flutter/Kotlin |
| Backend | **Local project, no Supabase**: SQLite + Prisma, custom auth |
| Node.js | Installed via `winget install OpenJS.NodeJS.LTS`: **v26.15.0**, npm 11.21.3 |
| Visual direction | **Purple/lavender reference design** (session 4). It replaces the session 3 "meals-hotel board" look. |
| Catalogue expansion | **USDA FoodData Central bulk import + curated Indian dishes** (session 6). No paid APIs or keys. |
| Meal budget | **Removed fully** (session 6). Weights redistributed; DB column kept unused; documented as a deviation from SRS FR-07. |
| Provenance labels | **Split by dataset** (session 6): SR Legacy = "Verified source"; FNDDS and curated = "Estimate". |
| Barcode scanning | **Removed** (session 6, in the redesign spec). Manual food entry replaces it; saved products are kept. |
| Visual direction (session 7) | **"Spice market"** (picked from options): vibrant food-group colours + real food photos, aubergine shell, no violet. Then the dashboard was matched to the user's "Pastel Nutrition Tracker Dashboard.png", and every card got its own design. |
| Personalised targets (session 7) | Mifflin-St Jeor + activity factor + goal adjustment with safety floors. A weight change recalculates targets only while they are "personalised", so targets typed in on /goals are never overwritten. |
| Water goal (session 7) | Follows the body profile on its own (`NutritionGoal.waterBasis`); a goal typed in by hand is never overwritten; none for special needs / under 18. |
| Analytics & Water pages (session 7) | First kept untouched; later the user asked for both to be redesigned too (done, no functional change). |
| Gmail-only sign-up + forgot password (session 7) | **Built, then removed at the user's request** because email sending (Gmail SMTP app password) was not set up. The app is back to plain email + password. |
| Sparkle icons (session 8) | **Removed app-wide.** Decorative ones deleted; where a slot needs an icon (nav "Suggestions", landing feature card, suggestions empty state) it is now a chef's hat. |
| AI assistant (session 8) | The user asked for a Gemini chatbot + smart suggestions (their brief was written for Android; built the web equivalent instead) and to **keep current functionality the same**. Gemini is the second external service the user approved. Gated on the existing `User.aiConsent` switch; nothing about logging, suggestions or analytics changed. |
| Assistant look (session 8) | Matched to the user's reference image "NutriTrack AI Muscle Gain Guide 1.png": a light-blue frosted-glass water theme, **scoped to the assistant page only**. The rest of the app stays "Spice market". |
| Gemini model (session 8) | `gemini-3.5-flash-lite` (≈2 s replies). The requested `gemini-2.5-flash` is retired for new keys; `gemini-3.8-flash` took 109 s and then reported overload; the `gemini-flash-latest` alias doesn't exist for this key. Override with `GEMINI_MODEL`. |
| GitHub (session 8) | Pushed to `roshanantony3562/NutriTracker`. The access token is **never** stored in the project; it lives in Windows Credential Manager. |

## 3. Setup

- Created with `create-next-app@15`: TypeScript, Tailwind v4, ESLint, App Router, `src/` directory.
- Dependencies:
  - runtime: `prisma@6`, `@prisma/client@6`, `bcryptjs`, `jose`, `zod`, `lucide-react` (added in session 4), `sharp` 0.35.6 (session 7, profile photos; already installed with Next.js, now declared)
  - dev: `vitest`, `tsx`, `@types/bcryptjs`
- npm 11's `allowScripts` gate blocked install scripts, so Prisma and esbuild were approved explicitly.
- A vitest peer-dependency conflict was fixed by moving `@types/node` to v24.
- `.env` holds a random 48-byte `AUTH_SECRET` and is git-ignored. `.env.example` contains no secrets.
- `next.config.ts` accepts an optional `NEXT_DIST_DIR` (default `.next`). A verification build can then run beside a live `next dev` without either one overwriting the other's output. Session 7 raised the server-action body limit to 6 MB (`experimental.serverActions.bodySizeLimit`) for un-shrunk profile photos.
- Session 8:
  - runtime dependency `@google/genai` 3.12.0 (official Google Gen AI SDK). npm reported that `protobufjs`'s install script is not in `allowScripts`; the app does not need it.
  - `.env` / `.env.example`: `GEMINI_API_KEY` (server only, never sent to the browser) and optional `GEMINI_MODEL`.
  - Git 2.56.1 installed by the user (winget's download kept timing out). Repo-local identity `roshanantony3562` with the GitHub noreply email, so no personal email is in the history.
  - `.gitignore` additions: `prisma/*.db` and `*.db-journal` (real accounts and logs), `.next-verify/`, the `390x844/` and `.impeccable/review|questions/` screenshot folders, `.claude/settings.local.json`; `!.env.example` so the template is committed.

## 4. What is built

### 4.1 Data layer
- `prisma/schema.prisma`: all 14 SRS entities plus `FoodReport`, with indexes, cascades and timestamps.
  - Nutrient columns allow null, so **unknown is never stored as zero**.
  - Each meal log item stores a snapshot of its nutrients when it is logged.
- Migrations: `20261215065158_init`; session 6 added two **additive** migrations, `20261216090000_food_source_id_and_region_index` (`Food.sourceId` unique, `Food.region` index) and `20261216100000_meal_item_client_key` (`MealLogItem.clientKey` unique). No column was dropped and no user data changed.
- Session 7 migrations (all hand-written and applied with `prisma migrate deploy` after a DB backup; drift check empty each time):
  - `20261216120000_body_profile_and_weight`: `BodyProfile` (height, goal weight, age, sex, activity level, weight goal, special needs) and `WeightEntry` (`@@unique([userId, date])`).
  - `20261216180000_water_basis`: `NutritionGoal.waterBasis` (general_reference | user_set | personalised), backfilled from `basis`.
  - `20261216200000_user_avatar`: `UserAvatar` (one 256 px JPEG per user, cascade delete), kept out of `User` so the bytes aren't read on every query.
  - `20261216220000_email_verification` and `20261216230000_remove_email_verification`: added `User.emailVerifiedAt`, `User.sessionVersion` and `EmailToken`, then dropped `emailVerifiedAt` and `EmailToken` again. `User.sessionVersion` stays.
  - DB backups: `prisma/dev.db.bak-before-body-2026-12-16`, `…-before-water-basis-…`, `…-before-avatar-…`, `…-before-email-verification-…`, `…-before-removing-email-verification-…`.
- `src/data/catalogue.ts`: 57 seeded foods; `src/data/catalogue-extra.ts`: 84 curated Kerala / South Indian / North Indian dishes (added by `npm run import:catalogue`).
  - Each food has regional aliases, household servings, allergens, prep time and suitable meal types.
  - Every curated food is `verified: false` and shows "Estimate".
- **Imported catalogue** (`scripts/import-usda.ts`): 7,448 USDA SR Legacy foods (`verified: true`, "Verified source") and 5,203 FNDDS survey foods ("Estimate"). Per-100 g nutrients, missing = null, allergens unknown, `mealTypes` empty so they are never suggestion candidates. Idempotent by `Food.sourceId` (`usda-sr:<fdcId>`, `usda-fndds:<fdcId>`, `curated:<key>`).
- `src/lib/catalogue/taxonomy.ts`: 22 browse groups (12 cuisines, 10 food groups); diet and cuisine inferred from names with whole-word matching, "unknown" when unsure.
- `prisma/seed.ts` creates:
  - the seeded catalogue and one ingredient-based recipe
  - an admin user
  - a demo user (eggetarian) with 7 days of logs. The seed still writes the now-unused budget and cost values.

### 4.2 Calculation and engine (pure functions, unit-tested)
- `src/lib/nutrition/calc.ts`: converts servings to grams, scales nutrients and aggregates them with coverage tracking. Totals with missing data are shown as partial (≥).
- `src/lib/nutrition/recipe.ts`: nutrients per cooked yield and per serving.
  - A nutrient is unknown if any ingredient lacks it.
  - Allergens are combined across ingredients.
- `src/lib/engine/gaps.ts`:
  - **Completeness:** how much of the day the logged meal slots cover, and how complete their data is. The result is a level of none, low, medium or high.
  - **Gap analysis:** compares intake with the share of the target expected so far. Each nutrient gets a status: below, on_track, above, unknown, insufficient_data or no_target. Every result carries a caveat.
- `src/lib/engine/swap.ts`:
  - Hard filters: diet hierarchy, dislikes and allergies. Missing allergen data counts as not safe.
  - Four weighted factors: goal 45%, preference 30%, practicality 15%, variety 10% (budget removed in session 6).
  - Day-aware plan from the actual log (`chooseTargets`): **gap** (fill flagged gaps), **light** (energy target met → fibre-rich, lighter), **balance** (little eaten → balanced meal sized by `mealEnergyShare`). Foods eaten today rank last.
  - Explanations and the one-line "why" are generated from the factors themselves, so they always match the score.
- Other engine modules:
  - `mealType.ts`
  - `parse.ts`: a deterministic matcher for typed or spoken descriptions
  - `weekly.ts`: weekly insights and the Goal Coach, which suggests target changes but never applies them

### 4.3 Auth and security
- Middleware guards all routes except `/`, `/login` and `/signup`.
  - It also excludes static assets: `_next/static`, `_next/image`, `/food/` photos, the icon and the manifest.
  - The admin area requires the admin role.
- `requireUser()` / `requireAdmin()` run in every page and action. All queries are scoped to the signed-in user.
- Zod validates every input.
  - Login gives the same error for an unknown email and a wrong password.
  - After login, users are only redirected to paths inside the app.
- **Login rate limiting** (`src/lib/rateLimit.ts`, `FailureLimiter`):
  - Limits: 5 failures per email and 20 per client IP, each per 15 minutes.
  - The lock is checked before the password, and a successful login clears the email's count.
  - Counts live in memory on `globalThis`.
- Meal adds carry a client key (`MealLogItem.clientKey`, unique); a repeated key returns "Already added", and another user's key is rejected. Suggestion log actions claim the row with a status-guarded `updateMany`, so a double tap logs once.
- `changePassword` checks the current password with bcrypt and shares the login rate limiter. Since session 7 it also bumps `User.sessionVersion`: every other device's session stops working and the current device gets a fresh cookie (`signIn` in `src/lib/auth.ts`).
- Session check (session 7): `getSession()` / `requireUser()` load the user and compare the cookie's version with `User.sessionVersion`. Because the middleware can't read the DB, it no longer bounces signed-in visitors off `/login` and `/signup`; those pages redirect themselves.
- Profile photos are served only to their owner by `/api/avatar` (401 signed out, 404 none). Versioned URLs (`?v=<updatedAt>`) are cached; unversioned requests are `no-store`.
- Assistant (session 8): every request needs a signed-in user **with AI consent on**, and is limited to 30 per user per 10 minutes (`assistantLimiter` in `src/lib/rateLimit.ts`, the same in-memory `FailureLimiter`). The Gemini key is read only in server code; client bundles were checked and contain neither the SDK nor the key name. What is sent to Google is minimised (§4.7).

### 4.4 Server actions and API
- **Actions:**
  - auth: signup, login, logout
  - meals: add (idempotent with client key), update, delete, repeat
  - water: add, delete
  - suggestions: generate (day-aware, up to 6 options), log now, accept to plan, reject + regenerate, log a planned item, remove a planned item
  - profile: preferences (onboarding, now continues to `/body?setup=1`), section editors (`saveProfileSection`: personal, food, restrictions, privacy, water; water marks the goal "set by you"), change password, reminders, delete logs, delete account
  - body (session 7): `saveBodyProfile`, `logWeight`, `deleteWeightEntry`, `switchToPersonalisedTargets`, `switchToPersonalWater`
  - avatar (session 7): `uploadAvatar` (sharp: rotate, 256 px square crop, JPEG, metadata stripped; 5 MB cap), `removeAvatar`
  - goals: save, reset (refuses < 1000 kcal)
  - foods: create recipe, report, save manual product (packaged / dish / drink)
  - admin: update food, resolve report
  - assistant (session 8): `askAssistant` (one chat turn), `getAssistantSuggestions` (3–5 tips), `enableAiConsent`
- **API routes:**
  - `/api/foods/search`: `q`, `group` (browse key), `offset`; token AND search over name, local names, category and cuisine; ranked; 30 per page with `hasMore`. Each result includes `per100` {kcal, protein, carbs, fat, unit} and a `sourceTag`.
  - `/api/foods/[id]`: includes `category`.
  - `/api/parse`
  - `/api/export` (session 7: also exports body profile, weight history and the profile photo as base64)
  - `/api/avatar` (session 7)

### 4.5 User interface (current: "Spice market", session 7)

The full design system is in `DESIGN.md` (tokens in `src/app/globals.css`). The purple/lavender description from sessions 4–6 is out of date; what stays true from it: tokens-only colours, the type scale, `PageHeader` / `DateSwitcher` / `ProgressRing` / `FoodThumb` / `EmptyState`, sidebar on desktop and bottom bar on phones.

- **Look:** #F8F7F4 ground, white 22 px cards with a hairline border, #D9472B accent, #292331 ink, #77717D muted, aubergine `#3a1d3f` shell, Plus Jakarta Sans. Each food group has its own colour; real food photos in `public/food/cat/` (24 files) show next to food names.
- **Bottom bar:** the active tab is a terracotta pill holding icon + label.
- **Cards, each with its own composition** (`src/components/MealCard.tsx` and the pages):
  - Meal cards: breakfast sunrise gradient + sun, lunch white with leaves and photos at the bottom, dinner a dark night card with moon and stars, snacks coral dots with a side photo; each has its own empty-state illustration and "Log {meal}" button.
  - Dashboard: meal progress ring + one checkpoint per meal; Calories card (big ring, bold Eaten figure, target/remaining tiles); Nutrition breakdown (protein/carbs/fat rings, fibre/water bars); recommendation card (photo with gradient, badge, score); water card that fills like a glass; weight card as a scale ruler; day summary with round nutrient badges.
  - Suggestions: hero photo with a score ring; alternatives with round photos and rank badges. Food detail: name on the photo, floating kcal chip. Log tray: header in the meal's colours (`src/lib/mealTheme.ts`). Settings: aubergine band with decorative circles, profile photo uploader.
  - Water page: a filling glass with a moving wave, glass-count chips, preset tiles (150/250/500 ml), a "Your water goal" card that explains the number, and a droplet timeline of entries.
  - Analytics: icon headers, tinted chart areas, labelled dashed target lines, the average of fully logged days, donut with the week's macro kcal in the centre, numbered "This week" insights.
- Decorative helpers `.deco-dots`, `.deco-ticks`, `.deco-stars`, `.wave-drift`, `.tap`; all motion is off under `prefers-reduced-motion`.
- `/hero-demo` shows the hero-ascii component added on request (signed-in only).
- Session 8: no sparkle icons anywhere (chef's hat where an icon is needed). New entry points to the assistant: an "Assistant" item in the desktop sidebar and a chat button in the dashboard header. The phone tab bar keeps its 5 tabs.
- **Assistant page, "aqua" theme** (session 8; only on `/assistant`): `.aqua`, `.glass`, `.droplet`, `.aqua-in`, `.aqua-dot` in `globals.css`; `src/components/assistant/AquaShell.tsx` (full-height frame, header with back / logo / "Your Nutrition Assistant" / new-chat, decorative droplets, and the `DropBot` water-drop robot avatar as an SVG). Navy user bubbles, white glass assistant bubbles, replies' "- Label: detail" bullets drawn as icon rows, a "Get tips" bubble ending in a navy "Show meal ideas →" link to `/radar`, quick actions (Check my nutrition, Get tips, Track water, More; icon over label on phones), "Ask anything…" pill with a round send button. The set-up and consent screens use the same frame.

### 4.6 Personalised nutrition, weight and water (session 7)

- `src/lib/nutrition/personal.ts` (`computePlan`, pure, unit-tested): BMI; Mifflin-St Jeor BMR; activity factors 1.2–1.9; lose = −min(500, 20 %) with a floor of max(BMR, 1200 F / 1500 M / 1350 unspecified); gain = +10 % clamped to 250–400 kcal; protein 1.0 / 1.2 g/kg (reference weight at BMI 25 above BMI 25), 10–30 % of energy; fat 25 %; carbs the rest; fibre 14 g/1000 kcal (20–40 g); water `personalWater()` = 30 ml/kg + activity extra (0–1000 ml), 1.5–4 L, rounded to 50 ml.
- Safety: no targets (guidance only) under 18 or with special needs (pregnancy, medical conditions, disordered eating); a "lose" goal at BMI < 18.5 is applied as "maintain"; flags for an underweight goal, a goal that points the wrong way, > 20 % change and BMI ≥ 40 or < 16; BMI is described, never diagnosed.
- `src/lib/body.ts`: `applyPersonalTargets(userId, "apply" | "if-personalised")` writes energy/macros (basis) and water (`waterBasis`, via `nextWaterGoal` in `src/lib/nutrition/waterGoal.ts`) separately.
- Pages: `/body` (profile form with live preview, target grid, flags), `/weight` (log form, chart with goal line, history list that doubles as the table view); Goals and Settings show where targets come from (`BASIS_LABEL`).
- Example results (unit tests): 50 kg / 160 cm / 22 F / moderate / gain → 2150 kcal, 60 g protein, 2.0 L water; 75 kg / 175 cm / 30 M / moderate / lose → 2130 kcal, 90 g protein, 2.75 L water, about 22 weeks to goal.

### 4.7 NutriTrack Assistant (session 8)

- **Files:** `src/lib/ai/gemini.ts` (client, system instruction, chat, tips, error mapping), `src/lib/ai/context.ts` (day summary), `src/app/actions/assistant.ts`, `src/components/AssistantChat.tsx`, `src/app/(app)/assistant/page.tsx`, `src/lib/ai/gemini.test.ts`.
- **Chat:** multi-turn. The browser keeps the conversation (sessionStorage, per user and tab, last 60 messages) and sends it with each message; the server replays the last 20 turns as the Gemini chat history, so no schema change was needed. The current day summary rides along with each new message.
- **Tips:** `contextualSuggestions` asks for 3–5 items as JSON (`responseJsonSchema`: title, detail, a follow-up question), validated with zod. The follow-ups become quick-question chips.
- **System instruction:** Kerala/Indian home food and household servings; respect diet, allergies and dislikes; logs are estimates and unknown is not zero; no diagnosis, prescriptions or extreme restriction; defer to a clinician for special needs; short replies with "- Label: detail" bullets; the assistant can't change logs and points to the right page instead.
- **Sent to Google:** the message, the conversation so far, and a day summary (meals logged, nutrient totals vs targets and their status, water, diet, allergies, dislikes, ingredients at home, wellness goal, a special-needs flag). **Never** name, email, weight or body measurements.
- **Consent:** the existing `User.aiConsent` switch. Its wording in Settings → Privacy and in onboarding said "no data leaves this server for AI"; it now describes exactly what the assistant sends. Users without consent see a screen listing what would be sent, with a "Turn on" button.
- **Errors:** friendly messages for no key, rejected key, retired model (404 → "set GEMINI_MODEL"), rate limit (429), Gemini unavailable (5xx), no internet, blocked or empty replies. Brief 500/503s are retried once (seen in testing). Unexpected errors are logged on the server with Google's original error.
## 5. Session log

### Session 1: build the prototype
- Read the SRS and inspected the environment. The folder held only the PDF, and Node.js, git and Graphify were missing.
- Presented the plan first, as the master prompt requires: stack, database, screens, priorities, risks and a 5-day build order.
- Built everything in §4.1–4.4, plus the first UI (a calm green palette).
- Bugs found and fixed:
  1. **Floating-point completeness:** breakfast + lunch + dinner shares summed to 0.8999…, so a fully logged day didn't count as complete. Fixed by rounding (caught by a unit test).
  2. **Tailwind v4 `@apply`:** a custom class can't `@apply` another custom class, so the button styles were expanded.
  3. **Hydration risk:** reminders read `Notification` during render. It now reads it in `useEffect`.
  4. **Camera scanner:** the stream was attached to a video element that was then unmounted. It now uses one persistent `<video>` element.
  5. **Test harness:** the form helper submitted the wrong form on /goals. It now picks the form that contains the target field.

### Session 2: login rate limiting
- Added `FailureLimiter` (§4.3).
- 5 new unit tests and 1 new action check ("login locks after 5 failed attempts").

### Session 3: "meals-hotel board" redesign (superseded)
- A cobalt / turmeric hand-painted-board look with Rozha One + Hind.
- Fully replaced in session 4. What carried over:
  - the copy change "Possibly below" → "Possibly low"
  - the SVG check mark
  - the three-state next-meal card logic

### Session 4: purple/lavender redesign (superseded in session 7)
- Redesigned every page to match the user's reference image (§4.5).
- Additive changes only:
  - `per100` in search results and `category` in food detail
  - `?food=` on the log page
  - `/food/` excluded from middleware so `next/image` can fetch photos without a cookie
  - optional `NEXT_DIST_DIR` support in `next.config.ts` and `scripts/actions-test.ts`
- No schema, dataset, API contract, server-action or auth logic changed. No feature was removed.
- Removed `src/components/Icon.tsx`, which nothing imported any more.
- Updated the smoke-test page text checks: "Quick Actions", "Log Food", "Nutrition Analytics", "Your Goals".
- Fixes made during the session:
  - **Lost imports:** a scripted edit dropped two imports from `LabelLens`. They were restored and caught by tsc.
  - **Avatar initials:** they showed "A(" for "Anu (demo)". Initials now ignore text in brackets and punctuation.
  - **Quick-action tiles:** they had uneven heights on phones and are now equal.
  - **Hero image:** it returned a 400 because middleware redirected the optimizer's request to the login page. Fixed with the `/food/` matcher change.
- Note: running `npm run build` while `next dev` was running overwrote the dev server's `.next` folder. Restart the dev server after any build into `.next`, or build with `NEXT_DIST_DIR`.

### Session 5: design-system cleanup, responsive fixes and QA (16 Dec 2026)
- **Method:**
  - **Audit:** the unslop detector plus judgement checks. The unslop canon server was not connected, so this is not a canon-verified pass. All findings were re-checked by hand before fixing.
  - **Fixes:** applied with impeccable, within the existing purple/lavender brief.
  - **QA:** a code read of every action, API route and interactive component.
  - **Layout:** a headless Edge capture script that checks horizontal overflow on every page at five widths.
- No schema, dataset, API contract or feature changed, and no copy changed apart from error and hint messages.
- **Design tokens** (`globals.css`), found by the unslop detector (301 → 119 hits; the remaining ones are legitimate one-offs: token definitions, grid ratios, logo artwork, the category tile palette):
  - New colour tokens: `success`/`success-soft`, a `-soft` well tint for each macro, `fibre`, `iron`, `calcium`, `water-soft`/`water-ink`, `accent-bright`, `accent-night`, `viewfinder`. Nutrient, chart, factor and admin colours now read `var(--…)`, not hex. This fixed a carbs drift (`#d99210` in icons versus `#e9a21b` in charts).
  - Type scale replaces 18 ad-hoc pixel sizes: `text-micro` 11.5, `caption` 12.5, `small` 13.5, `ui` 14, `body` 15, `lead` 16, `title` 17, `heading` 20, `h1` 28, `figure` 32, `display` 44, `hero` 60.
  - Shadow tokens `shadow-card`, `shadow-accent`, `shadow-board`. The `xs` breakpoint is 400 px.
  - Gradients now appear only on primary buttons, as the brief says. Avatars and quick-action wells are solid violet. `.btn-next` is an alias of `.btn-primary`.
- **Responsive** (Edge headless at 320/360/390/768/1366 px; 0 overflows in 78 captures):
  - Meal pickers and meal slots use a 2×2 grid below 400 px. The insights donut row wraps. The delete-confirm row wraps.
  - Grid children in `main` get `min-width: 0`, which fixed the admin catalogue overflow at 320/390 px. Gap Radar chips wrap.
  - Tab-bar labels use fluid sizes so they fit at 320 px.
- **Functional bugs fixed:**
  1. Accepting or rejecting an option that was already accepted, logged or rejected was allowed, so a meal could be logged twice. These actions now require `pending`.
  2. A recipe with an ingredient whose diet was unrecognised was labelled vegan. It is now non-vegetarian (most restrictive).
  3. Food and water could be logged for future dates. "Repeat" could copy a day onto itself. Both are now refused on the server (`isLoggableDate`).
  4. The "Enter a label" link (`/scan#manual`) didn't open the manual form. The form is now also styled as a card.
  5. The meal-item editor showed nothing while loading, labelled ml products as "g", and allowed invalid quantities.
  6. Reminders threw on Android Chrome (`new Notification`). They now fall back to a service worker.
  7. The login redirect dropped the query string (`?date=`, `?food=`).
  8. The delete-confirm input ids contained spaces.
  9. Deleting a reminder showed no feedback and no error.
  10. Ingredient search showed no loading, empty or error state.
  11. The barcode error message had a doubled full stop. An expired session now shows a clear message.
- The quantity hint now matches the actual rule ("above 0 and up to 50").

### Session 6 — UI/UX redesign and functional improvements (16 Dec 2026)

Spec: "NutriTrack AI – UI/UX Redesign and Functional Improvement" (pasted by the user). Analytics (`/insights`) and the Water tracker (`/water`) were left as they were; the only change on `/water` is the reminders link now pointing at `/settings/notifications`.

- **Safety first:** the DB was backed up to `prisma/dev.db.bak-2026-12-16` before any change. The DB was never re-seeded; demo accounts and logs are untouched.
- **Log Food, several foods per meal:** a meal tray (`src/components/LogFood.tsx`) shows every item in the chosen meal with combined kcal/protein/carbs/fat, edit and delete per item, and the day's kcal left. Search results have a one-tap **+** (adds the default serving) or open the serving picker; the search query stays while picking. Duplicate submissions are blocked with a client key (`MealLogItem.clientKey`, unique) and a retry-safe meal-log upsert. "Enter a food manually" (`/foods/new`) replaces label scanning.
- **Home dashboard** rewritten: greeting + date, calorie ring with kcal left, macro bars, Log Food button, four meal cards, next suggested meal, water card with +250 ml, short day summary. The form-like edit sections and the per-meal budget were removed.
- **Meal suggestions use the actual day's log** (`src/lib/engine/swap.ts`): gap mode (fill flagged gaps), light mode (energy already met → fibre-rich, lighter options), balance mode (little eaten → balanced meal sized to the energy share left for this meal); foods eaten today rank last. New "why" sentence per option. `/radar` UI: recommended card with why, serving, macros, score breakdown; buttons **Log This Meal**, **Add to Meal Plan**, **Show Alternatives**, **Not for me**. Status-claim guards stop double logging.
- **Budget removed:** filter, weight, preference field, cost inputs and copy. Weights: goal 0.45, preference 0.30, practicality 0.15, variety 0.10.
- **Catalogue:** `scripts/import-usda.ts` (streams USDA CSVs; nutrients per 100 g; missing = null; idempotent by `sourceId`), `scripts/import-catalogue.ts` + `src/data/catalogue-extra.ts` (84 curated dishes). `src/lib/catalogue/taxonomy.ts` (22 browse groups, conservative diet/cuisine inference from names), `src/lib/catalogue/search.ts` (token AND search over name, local names, category, cuisine; ranking). `/api/foods/search` rewritten with group filter, paging and per-100 g macros. Imported foods are never suggestion candidates.
- **Barcode removed:** `/scan`, `LabelLens`, `/api/barcode/[code]`, `src/lib/barcode.ts`, `saveScannedProduct`, the `OFF_LOOKUP_ENABLED` setting.
- **Profile & Settings:** overview (avatar, name, email, diet, kcal goal, water goal) + 8 cards with saved values; separate editors at `/settings/personal|food|restrictions|water|notifications|privacy|security` (`src/components/settings/SettingsSection.tsx`, `src/components/SettingsEditors.tsx`); actions `saveProfileSection` and `changePassword` (zod-validated, rate-limited, bcrypt check). Onboarding still uses `PreferencesForm`.
- **Tokens:** added `fibre-soft`, `iron`/`iron-soft`, `calcium`/`calcium-soft` colour utilities; removed the unused `viewfinder` token. New `rise` (staggered fade-up) and `bar-fill` animations; both respect reduced motion.
- **Routing note:** each settings editor is its own route folder that renders the shared `SettingsSection`. A single `[section]` dynamic route returned 200 for unknown sections, because `loading.tsx` starts streaming before `notFound()` runs.
- **Bug found by the new tests and fixed:** the search pool for seed/curated foods used `NOT LIKE 'usda%'`, which in SQL also drops rows with a NULL `sourceId`, so original seed foods (e.g. "Tea with milk & sugar" for *chaya*) disappeared from search.
- **Tests added** (none removed or weakened): unit tests for search, taxonomy, curated-data integrity, multi-item aggregation and 9 day-aware engine scenarios; action checks for multi-item meals, duplicate submits, per-item delete, dashboard totals, Log This Meal double-tap, no repeat, every settings editor and change password; smoke checks for removed routes, settings pages and expanded search. The smoke test now reads the demo user's latest logged day, fixing the stale-seed-date failure from session 5.

### Session 7: redesign, personalised nutrition, profile photo (16 Dec 2026)

Standing rules this session: no change to existing functionality unless asked; never `npm run db:seed`; schema changes only through hand-written migrations + `prisma migrate deploy`, after a DB backup, with the dev server stopped for `prisma generate`.

- **Questions answered:** food count in the dataset (now 12,794); started `npm run dev`.
- **hero-ascii component** added on request (demo page `/hero-demo`).
- **Food thumbnails** next to food names, using real category photos in `public/food/cat/`.
- **"Spice market" redesign** of the whole UI (the user found the violet look plain and "AI-built"; asked for vibrant colour and food images). Recorded in `DESIGN.md`.
- **Meal-card redesign** to a brief (palette #F8F7F4 / #FFFFFF / #D9472B / #292331 / #77717D, Plus Jakarta Sans).
- **Personalised Nutrition Recommendation System** (§4.6): body profile, Mifflin-St Jeor targets, macros, fibre, water, weight history with chart and remaining kg, recalculation on weight change, per-user data, safety rules. Onboarding now continues to body setup. The weight field moved out of the preferences form. Turning weight features off deletes body data. Checked with a two-user browser run: separate targets, history kept, one entry per day, no cross-user delete.
- **Dashboard matched to "Pastel Nutrition Tracker Dashboard.png"** (header with bell and avatar, gradient Log Food pill, meal progress card, meal grid, healthy-choice banner, right column of cards).
- **All cards redesigned** so each has its own look (§4.5), across dashboard, suggestions, food detail, log tray, settings, empty states; then the **Analytics and Water pages** too, when the user asked. No calculation, data or navigation changed. The only additions: the average of fully logged days on each analytics chart and "X L to go" on the water page.
- **Personal water goal** for every user with body details (own `waterBasis`; explained on the Water page with a one-tap "Use X L").
- **Profile photo upload** (Settings): shrunk in the browser, re-encoded on the server with sharp (GPS/camera metadata removed), private `/api/avatar`, shown in the settings card and dashboard header, removable, included in the export.
- **Support questions:** the laptop couldn't open the home page because that browser's account (a personal Gmail account) hadn't finished onboarding (the dashboard redirects to `/onboarding`), and `/home` is not a route (home is `/dashboard`). Admin access is the seeded `admin@nutritrack.local` account. Passwords can't be read back (bcrypt hashes); they can only be reset.
- **Gmail-only sign-up with emailed codes + forgot password by email: built, then removed.** It was complete and passed a 16-step browser test, but no Gmail SMTP app password was set, so codes only reached the server log. The user asked to go back to the previous login. Everything was removed (pages, actions, mail code, `nodemailer`, DB fields via a migration); kept: the session version, so a password change still signs out other devices.
- **Fixes along the way:** the headless screenshot script once clicked the app's own Log out (it now only signs in on `/login`); meal-card chips overlapping at 390 px; badge text truncating on desktop; a `-0` adjustment in `computePlan`; a stale shadow DB file breaking the drift check; avatar responses cached under an unversioned URL.

### Session 8: Gemini assistant, aqua chat theme, GitHub (21 Dec 2026)

Standing rule this session: keep current functionality the same. No schema change, no migration, no re-seed.

- **Started `npm run dev`.**
- **Sparkle icons removed** everywhere (dashboard and suggestions badges, suggest button, water page tag and button, landing page); chef's hat in the nav, landing feature card and suggestions empty state.
- **Gemini assistant** (§4.7). The pasted brief asked for an Android app (Kotlin, Gradle, `BuildConfig`); the project has no Android code, so the user agreed to the web equivalent: `.env` instead of `local.properties`, server actions instead of a ViewModel, type-check + build instead of `assembleDebug`.
- **API key added** by the user. Testing it showed the planned default model name didn't exist and `gemini-2.5-flash` is retired, so the default became `gemini-3.5-flash-lite` after timing four models. An early chat had failed with only a generic message; that led to the retired-model message, server logging of the original error, and the one-time retry.
- **Chat restyled** to the user's reference image (§4.5). Differences from the image on purpose: the app's own logo; a speech-bubble icon in the input instead of the sparkle; the top-right button starts a new chat (no conversation history exists to show); a one-line "not medical advice" note. Checked with headless Chrome (CDP) as the demo user at 390 × 844 and 1440 × 900 in four states (conversation, tips, empty, consent). The demo user's AI consent was switched on only for each capture and restored to off; no real account was used. Fixes from the captures: chips wrapping and overflowing on phones, messages cutting off under the header, a bounce easing flagged by the design checker.
- **GitHub:** `.gitignore` hardened (§3), all 196 pushable files scanned for the Gemini key, the token and `AUTH_SECRET` (none found), two personal email addresses removed from this file, README "Repository" section added, first commit `4333f66` (182 files) pushed to `main`.
## 6. Verification

**Session 8 (latest):**

| Check | Result |
|---|---|
| `npx tsc --noEmit` | ✅ clean |
| `npx eslint` on changed files | ✅ clean |
| `npx vitest run` | ✅ 101/101 (7 files; new: `src/lib/ai/gemini.test.ts`, error mapping) |
| `npx next build` (into `.next-verify`) | ✅ `/assistant` 9.7 kB first-load page JS; no SDK or key name in client chunks |
| Live Gemini through the app's code (demo account) | ✅ chat reply ≈5 s, second turn remembered the first, tips 3 items ≈1.6 s, no email in the context |
| Headless Chrome captures of `/assistant` | ✅ 4 states × phone and desktop, no page errors |
| Design checker (impeccable detect) | ✅ no findings |
| `npm run test:actions`, `npm run smoke` | ⚠️ not re-run (still last green in session 6) |

**Session 7:**

| Check | Result |
|---|---|
| `npx tsc --noEmit` | ✅ clean |
| `npx eslint src` | ✅ clean |
| `npx vitest run` | ✅ 98/98 (6 files; new: `personal.test.ts`, `waterGoal.test.ts`) |
| Headless Edge (CDP) runs | ✅ body/weight flow for two new users; profile photo upload, bad file, remove, privacy; card redesign screenshots at 1440 / 390 / 340 px with no console errors |
| Prisma drift check after each migration | ✅ empty |
| `npm run build`, `npm run test:actions`, `npm run smoke` | ⚠️ not re-run in session 7. The smoke test checks page text from the session 4–6 UI and will likely need its text checks updated for the redesign. |

**Session 6:**

| Check | Result |
|---|---|
| `npx tsc --noEmit` | ✅ clean |
| `npx eslint src scripts` | ✅ clean |
| `npm run build` (into `.next-verify`) | ✅ |
| `npm test` (vitest) | ✅ 80/80 |
| `npm run test:actions` (server actions, production build) | ✅ 54/54 |
| `npm run smoke` (HTTP against a running server) | ✅ 53/53 |
| Layout | ✅ Edge headless captures of dashboard, log, suggestions, settings, a settings editor and manual entry at 320 / 390 / 1366 px: 0 horizontal overflows |

**Still needs a manual check on a real device:**
- the offline banner
- the reminder permission prompt
- "Repeat yesterday" across a real day boundary

## 7. Known limitations / open items

- Curated nutrient values are **approximate estimates**. Check them against IFCT 2017 / USDA before claiming accuracy, then mark them verified on the admin page.
- Imported USDA foods: allergens unknown, US names and portions (plus 100 g), diet inferred from the name ("unknown" when unsure). They can be logged but are never suggested.
- `npm run db:seed` wipes the DB **including the imported catalogue**; run `npm run import:usda -- .usda-data` and `npm run import:catalogue` afterwards. The USDA downloads (about 71 MB) sit in the git-ignored `.usda-data/` folder and can be deleted after import.
- `prisma/seed.ts` still writes `budgetPerMealInr`/`costInr` values; they are unused.
- Ranking weights are project parameters, not clinically validated.
- Reminders only fire while the app tab is open. There is no offline data cache.
- Not implemented: photo-assisted logging.
- Assistant: needs internet, a `GEMINI_API_KEY` and the user's AI consent. The conversation is kept only in the browser tab (closing it clears the chat; there is no saved history). Its rate limit is in memory like the login limiter. Google retires models over time: when replies start failing with "model isn't available", set `GEMINI_MODEL` in `.env`. AI answers can be wrong; the app says so on the page.
- The GitHub token used for the first push was pasted into a chat. Revoke it at https://github.com/settings/tokens and use a new one; Git will ask for it once on the next push.
- Login rate limiting is in memory: it resets on restart and covers one process only.
- SQLite runs on one machine only. For deployment, switch the Prisma provider to PostgreSQL and move the limiter to the database or Redis.
- Food photos are per category (`public/food/cat/`), not per dish. To add one, put it in `public/food/`, map it in `CATEGORY_PHOTO` (`src/components/ui.tsx`) and credit it in `CREDITS.md`.
- `DESIGN.md` describes the current "Spice market" design; keep it in step with `globals.css`.
- `npm run smoke` / `npm run test:actions` were not re-run after the session 7 redesign; update their page-text checks and run them before a demo.
- Email features (verification, forgot password) are not in the app. Without email, a forgotten password can only be reset by someone with access to the database.
- Personal targets are estimates from equations, not medical advice; the app points under-18s and people with special needs to a professional.
- The unslop audit ran without its canon server. To get a canon-verified audit, connect it first: `claude mcp add --transport http unslop https://oleg.design/unslop/mcp`.
- Git on Windows shows "LF will be replaced by CRLF" warnings; they are harmless (files are stored with LF).

## 8. How to resume

```bash
cd "D:\project folder sem6\nutritrack"
npm run dev            # http://localhost:3000
npm test               # unit tests
npm run db:seed        # reset demo data (WIPES the local DB, imported catalogue and all real accounts; ask first)
git add -A; git commit -m "..."; git push   # publish to GitHub (main)
```

Assistant: put `GEMINI_API_KEY=...` in `.env` (key from https://aistudio.google.com/apikey), then turn on AI consent in Settings → Privacy & data or on `/assistant`. Optional `GEMINI_MODEL=<name>` to change the model.

Schema changes: back up `prisma/dev.db`, write the migration SQL by hand in `prisma/migrations/<timestamp>_<name>/`, stop `npm run dev`, then `npx prisma migrate deploy` and `npx prisma generate`. Never `prisma migrate dev` or `migrate reset` (they can wipe data).

Registered accounts (16 Dec 2026): the two seeded ones below plus two personal Gmail accounts (addresses omitted from the public repository).

Logins:
- Demo user: `demo@nutritrack.local` / `demo1234`
- Admin: `admin@nutritrack.local` / `admin1234`

To verify a production build while `npm run dev` is running (PowerShell):

```powershell
$env:NEXT_DIST_DIR = ".next-verify"; npx next build; npx next start -p 3100
# in another terminal:
$env:SMOKE_BASE_URL = "http://localhost:3100"; $env:NEXT_DIST_DIR = ".next-verify"
npm run smoke; npm run test:actions
```

See `README.md` for feature status and `docs/TEST_CHECKLIST.md` for the acceptance checklist and demo script.
