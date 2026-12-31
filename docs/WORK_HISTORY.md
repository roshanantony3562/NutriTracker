# Vital (formerly NutriTrack AI) — Work History

**Last updated:** 31 December 2026 (session 18, the Water page's human figure, live)
**Source spec:** `docs/NutriTrack_SRS.pdf` (Innovative Concept + SRS + Claude Code master prompt)
**Repository:** https://github.com/roshanantony3562/NutriTracker (branch `main`; see README "Repository")
**Current state:** a Next.js 15 app, **live at https://vital-health-fitness.vercel.app** on Vercel with Supabase PostgreSQL (since 23 Dec 2026), with the "Spice market" UI, restyled in session 15 (gym-photo landing and sign-in, teal glass shell, several matching colours, layouts for phone to large monitor; see `DESIGN.md`). It has personalised nutrition targets (Mifflin-St Jeor), weight tracking, a personal water goal and profile photos. Session 8 added an **optional Google Gemini assistant** (`/assistant`: multi-turn chat + 3–5 contextual tips) in its own light-blue "aqua" glass theme, and put the project on GitHub. Session 9 added a new apple logo, Gemini **food photo recognition** in the chat (estimate → confirm → log), Gemini **"Ask AI"** in the Log search, a floating water-drop assistant button, a motivational day-summary card, and started replacing category photos with **per-food photos verified by Gemini** (in progress). Session 10 **removed the meal Suggestions page** (`/radar`) and replaced it with a **personalised Workout module** (`/workout`): a rule-based weekly plan from the user's fitness and body profile, an animated stick-figure tutorial for each of 41 exercises, a full-screen workout player with saved progress, and history with streaks and charts. Later in session 10 the app was **renamed to Vital · Health & Fitness** with the user's ribbon logo, the chat started showing the **exact Gemini limit reason**, the exercise figures became **female and male demo athletes** in the user's art style and then **3D models** (three.js, drag to turn), and Home and Water got a **date picker** calendar. Sessions 11 to 14 added a security audit, the move to Supabase and Vercel, realistic workout demos with an admin exercise library, a fix for saves that stayed grey, and realistic rigged characters. Session 15 gave the app its new look, a side menu and layouts for larger screens. Session 16 rearranged the home cards, restyled the assistant, tidied the laptop layouts, and added photo cropping and the navigation jump on laptops. Session 17 added email verification at sign-up. Session 18 redesigned the Water page around a human figure that fills with water. Session 19 added more exercises, multi-week programs, optional customizing of the workout plan and a press-and-hold delete button. Latest checks (session 19):
- TypeScript and ESLint: clean; production build passes
- 261 unit and component tests (vitest): all pass
- On a local PostgreSQL: smoke 67, actions 61 and security 109 checks all pass. (The actions check "history lists the day" can still fail when the test plan has a rest day today)
- Live site: the public pages answer and `/water` asks signed-out visitors to sign in
- Not checked: signed-in pages on the live site, a real phone, Safari, Firefox (details in section 6)
- Everything is **committed, pushed and live**: app code `1baeafa` (31 Dec 2026), with the new Water page

---

## 1. At a glance

| Area | Current state |
|---|---|
| Framework | Next.js 15.5 (App Router), React 19, TypeScript, Tailwind v4 |
| Data | PostgreSQL on Supabase (Tokyo) + Prisma 6; started on local SQLite, moved in session 12 |
| Hosting | Vercel, Tokyo region: https://vital-health-fitness.vercel.app |
| Auth | Custom: bcrypt hashes, HS256 JWT in the HTTP-only `nt_session` cookie (`jose`) carrying a session version (a password change signs out other devices), middleware route guard, login rate limiting. Email + password; since session 17 a new account needs a 6-digit code sent to its email address |
| Engine | Deterministic, unit-tested: nutrition gap analysis (dashboard and analytics), and since session 10 a **workout recommendation engine** (`src/lib/workout/engine.ts`). The meal-suggestion (Smart Swap) engine was removed in session 10 |
| UI | "Spice market" design (`DESIGN.md`): Plus Jakarta Sans, #F8F7F4 ground, #D9472B primary action, teal glass sidebar, glass tab bar with a liquid drop, food photos, a distinct card composition per purpose (meal cards, calorie ring, macro rings, filling water glass, …) |
| Personalisation | Body profile + weight history (`/body`, `/weight`); targets from Mifflin-St Jeor with safety floors; personal water goal (30 ml/kg + activity); profile photo |
| Catalogue | 13,162 shared foods in the DB: 57 seeded + 454 curated foods, mostly Indian (estimates) + 12,651 imported USDA foods (SR Legacy = verified source, FNDDS = estimate); 22 browse groups |
| AI assistant | Optional, `/assistant` (session 8): Google Gemini via `@google/genai` on the server, default model `gemini-3.5-flash-lite`. Off without `GEMINI_API_KEY`; per user, only after AI consent. The Gap → Swap engine stays local and deterministic. Session 9: food photo recognition in the chat, "Ask AI" in the Log search, floating assistant button on every app page |
| Food photos | Session 16, live: every built-in food shows a photo, chosen from its name. 447 kinds of food share 428 pictures in `public/food/kinds/`, all CC0 or public domain, so no credit is needed. Similar foods share one photo (section 4.8) |
| Workouts | Session 10: `/workout` (today + week + streaks), `/workout/profile` (fitness questions), `/workout/history` (records, charts, calendar). Plans are per user, rebuilt when the profile changes, and stored in the database. Exercise demos are 3D athletes (woman or man, following the body profile's sex since session 16; three.js) with a 2D fallback; rebuilt in session 13 with realistic movement, Front/Side/Back views; since session 14 performed by realistic rigged characters (Microsoft Rocketbox), with the athletes made in code as the fallback. Session 19: 85 exercises, programs at `/workout/programs`, optional customizing at `/workout/customize`. Admins can browse every exercise at `/admin/workouts` |
| Branding | Session 10: **Vital · Health & Fitness**, ribbon logo (`public/brand/vital-mark.png`), PNG icons, favicon and manifest. Internal ids (package name, `nt_session` cookie, `@nutritrack.local` demo logins, repo name) unchanged |
| Source control | Git repo on GitHub (session 8). Everything up to session 19 is pushed (31 Dec 2026): `main` is the live PostgreSQL version, `workout-3d-upgrade` the same app on SQLite for the user's own folder. Secrets, the database, backups and screenshots are git-ignored |

## 2. Decisions made by the user

| Decision | Choice |
|---|---|
| App framework | **Next.js** (mobile-first web app / PWA) instead of the SRS's Flutter/Kotlin |
| Backend | At first a **local project, no Supabase**: SQLite + Prisma, custom auth. Since session 12: Supabase PostgreSQL (database only) and Vercel, same custom auth |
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
| Logo (session 9) | From the user's Gemini-generated image: a green apple with leaf and stem, a white disc with an orange progress arc and a green check, on a mint tile. The "NutriTrack" wordmark text was left as it was. |
| Assistant entry (session 9) | The dashboard header chat button was replaced by a **floating water-drop bot** (bottom right, all app pages except the chat), no backing circle; every ~45 s it waves and pops "Need help? Ask anything!". The phone bottom bar is hidden inside the chat and uses the chat's water theme elsewhere. |
| Chat quick actions (session 9) | The 4 buttons above the input became **one dropdown** (lightbulb) beside New chat; the chat blurs while it is open. |
| Food photos (session 9) | The user asked that every food show an image of exactly that food (e.g. Nendran banana), verified with Gemini, with a placeholder when none can be verified, and no nutrient data changed. Chosen: Wikimedia Commons photos with open licences, verified by Gemini; scope = the 140 curated / logged / suggested foods; the 12,651 USDA reference foods show the icon placeholder. |
| Photo logging (session 9) | The user asked for Gemini Vision food recognition in the chat. Photo estimates are saved as **estimates** with no catalogue link (source "AI photo estimate (Google Gemini)"), only after the user confirms. |
| App name (session 9) | A rename to "StayHealthy" was done and then **fully reverted** at the user's request. The name stays NutriTrack / NutriTrack AI. |
| Suggestions → Workout (session 10) | The user asked to **remove the meal Suggestions page completely** and put a personalised Workout module in its nav position. The old `MealSuggestion` / `UserFeedback` tables and their rows were **kept** (the user asked not to delete existing records); nothing reads them now, except the privacy export and "Delete all logs". |
| App name and logo (session 10) | The user asked to use the name and logo from their image `Gemini_Generated_Image_dcb6ecff7405cf88 (1).png`: **Vital · Health & Fitness**, with a navy and green ribbon mark. This replaces the session 9 rule to keep "NutriTrack". The repository, the `nutritrack` package name, the `nt_session` cookie and the demo logins (`@nutritrack.local`) were not renamed, so nothing breaks and no one is logged out. |
| Workout engine (session 10) | Rule-based and deterministic (no AI): the same profile on the same day gives the same plan, while the user id and date seed variety between people and weeks. Calories are always labelled estimates (MET × weight × time). |
| Hero and sign-in photos (session 15) | The user's gym photos: black shade on the hero, no food circles, the landing page dark from top to bottom, and a dark glass card on login, sign-up and 404. |
| Colours (session 15) | No purple, and not black in its place: several matching colours inside the app. Black only on the landing and sign-in pages. |
| Glass theme (session 15) | A trial the user may undo. It is all in `src/app/glass.css` and `GlassLens.tsx`; remove the lines marked in `src/app/layout.tsx` to switch it off. |
| Icons (session 15) | No AI-looking icons on the landing page or in the menu: drawn glyphs instead of the icon library. |
| Navigation (session 15) | A hamburger side menu, and a liquid-glass jump between the phone tabs. |
| Demo figure (session 16) | No switch: male users see the man, female users the woman. Without either answer the woman is shown. |
| Home cards (session 16) | Calories and Meals are one card. The user may undo this. |
| Laptop layout (session 16) | Tidy at every laptop size; the phone version must not change. |
| Food photos (session 16) | Wikimedia photos without credits, so only CC0 and public-domain files. Versions of the same food may share a photo; foods without a good photo keep the icon. |
| Email verification (session 17) | New users must confirm their email with a code sent from Vital's own Gmail account. This replaces the session 7 decision. Accounts that already existed were left as they are and don't need a code. |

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
- Session 9:
  - dev dependencies `jsdom`, `@testing-library/react`, `@testing-library/dom`, `@testing-library/user-event` (component tests only; nothing ships to the browser). npm again reported `protobufjs`'s install script outside `allowScripts`; not needed.
  - `vitest.config.ts`: also runs `src/**/*.test.tsx`; compiles JSX with the automatic runtime (`oxc.jsx`), since tsconfig keeps JSX as `preserve` for Next.js. Component tests opt into a DOM with `// @vitest-environment jsdom`.
  - `npm run photos:audit` (`scripts/food-photos.ts`), see §4.8.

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
- `src/lib/engine/swap.ts` (meal suggestions): **removed in session 10** with the `/radar` page.
- `src/lib/workout/` (session 10): `engine.ts` (plan generation), `stats.ts` (streaks, summaries, progression), `figure.ts` and `render.ts` (stick-figure kinematics and SVG drawing), `exercises.ts` (41-exercise library), `format.ts`, `data.ts` (server-side loading and plan lifecycle). Tests: `workout.test.ts`.
- Other engine modules:
  - `mealType.ts`
  - `parse.ts`: a deterministic matcher for typed or spoken descriptions
  - `weekly.ts`: weekly insights and the Goal Coach, which suggests target changes but never applies them

### 4.3 Auth and security
- Middleware guards all routes except `/`, `/login`, `/signup`, `/signup/verify` and `/api/cron/keep-alive` (which checks its own secret).
  - It also excludes static assets: `_next/static`, `_next/image`, `/food/` photos, the icon and the manifest.
  - The admin area requires the admin role.
- `requireUser()` / `requireAdmin()` run in every page and action. All queries are scoped to the signed-in user.
- Zod validates every input.
  - Login gives the same error for an unknown email and a wrong password.
  - After login, users are only redirected to paths inside the app.
- **Login rate limiting** (`src/lib/rateLimit.ts`, `FailureLimiter`):
  - Limits: 5 failures per email and 20 per client IP, each per 15 minutes. Since session 11 the IP is used only with `TRUSTED_PROXY_HOPS`; otherwise all visitors share 100.
  - The lock is checked before the password, and a successful login clears the email's count.
  - Counts live in memory on `globalThis`.
- **Email verification** (session 17; `src/lib/mail.ts`, `src/lib/signupToken.ts`, `src/app/actions/auth.ts`):
  - Sign-up emails a 6-digit code that works for 15 minutes. The account is created only after the right code.
  - Until then the sign-up is kept in an encrypted cookie (`nt_signup`) in the visitor's browser, not in the database.
  - Limits: 5 tries per code, 5 emails per address an hour, 300 emails a day in all (under Gmail's limit). They are shared through the database on the live site, and in memory on the SQLite version.
  - An address that already has an account gets a different email, and the page looks the same, so sign-up doesn't reveal who has an account.
  - Without `GMAIL_USER` and `GMAIL_APP_PASSWORD`, `npm run dev` prints the code in the terminal and a production server refuses new sign-ups.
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
  - workout (session 10, `src/app/actions/workout.ts`): `saveFitnessProfile` (form), `startWorkout`, `pauseWorkout`, `finishWorkout`, `logSet`, `completeExercise`, `skipExercise`, `undoExercise`. Session 19: `startProgram`, `leaveProgram`, `saveCustomDays`. Every action checks that the session or exercise belongs to the signed-in user and is today's. Guarded updates stop a double tap from crediting twice
  - (removed in session 10: the suggestions actions: generate, log now, accept, reject, log planned, remove planned)
  - profile: preferences (onboarding, now continues to `/body?setup=1`), section editors (`saveProfileSection`: personal, food, restrictions, privacy, water; water marks the goal "set by you"), change password, reminders, delete logs, delete account
  - body (session 7): `saveBodyProfile`, `logWeight`, `deleteWeightEntry`, `switchToPersonalisedTargets`, `switchToPersonalWater`
  - avatar (session 7): `uploadAvatar` (sharp: rotate, 256 px square crop, JPEG, metadata stripped; 5 MB cap), `removeAvatar`
  - goals: save, reset (refuses < 1000 kcal)
  - foods: create recipe, report, save manual product (packaged / dish / drink)
  - admin: update food, resolve report
  - assistant (session 8): `askAssistant` (one chat turn), `getAssistantSuggestions` (3–5 tips), `enableAiConsent`
  - assistant (session 9): `aiFoodSearch` (Log page "Ask AI"), `analyzeFoodImage` (food photo → estimate), `logPhotoEstimate` (save confirmed estimates). All behind the same consent + rate limit as the chat
- **API routes:**
  - `/api/foods/search`: `q`, `group` (browse key), `offset`; token AND search over name, local names, category and cuisine; ranked; 30 per page with `hasMore`. Each result includes `per100` {kcal, protein, carbs, fat, unit} and a `sourceTag`. Session 9: the ranked search moved to `src/lib/catalogue/query.ts` (`rankedFoods`, `catalogueWhere`, `FOOD_LIST_SELECT`) so "Ask AI" ranks the same way; the route's output is unchanged.
  - `/api/foods/[id]`: includes `category`.
  - `/api/parse`
  - `/api/export` (session 7: also exports body profile, weight history and the profile photo as base64)
  - `/api/avatar` (session 7)

### 4.5 User interface ("Spice market", session 7; restyled in session 15, see the session log and `DESIGN.md`)

The full design system is in `DESIGN.md` (tokens in `src/app/globals.css`). The purple/lavender description from sessions 4–6 is out of date; what stays true from it: tokens-only colours, the type scale, `PageHeader` / `DateSwitcher` / `ProgressRing` / `FoodThumb` / `EmptyState`, sidebar on desktop and bottom bar on phones.

- **Look (session 15):** clear glass cards (22 px corners) over a soft coloured light, #D9472B primary action, #1F1F22 ink, teal `#0d4f52` shell, blue `#14507f` highlight cards, teal `#0f766e` selection and links, Plus Jakarta Sans. Black only on the landing and sign-in pages. Each food group has its own colour; real food photos in `public/food/cat/` (24 files) show next to food names.
- **Bottom bar (session 15):** a floating glass bar; one liquid drop in the open tab's colour leaps from tab to tab (`TabBar` in `AppNav.tsx`).
- **Side menu and sidebar (session 15):** `NavMenu.tsx`, `AppNav.tsx`, drawn icons in `NavGlyphs.tsx`.
- **Cards, each with its own composition** (`src/components/MealCard.tsx` and the pages):
  - Meal cards: breakfast sunrise gradient + sun, lunch white with leaves and photos at the bottom, dinner an evening-blue card with moon and stars, snacks coral dots with a side photo; each has its own empty-state illustration and "Log {meal}" button.
  - Dashboard: meal progress ring + one checkpoint per meal; Calories card (big ring, bold Eaten figure, target/remaining tiles); Nutrition breakdown (protein/carbs/fat rings, fibre/water bars); recommendation card (photo with gradient, badge, score); water card that fills like a glass; weight card as a scale ruler; day summary with round nutrient badges.
  - Food detail: name on the photo, floating kcal chip. Log tray: header in the meal's colours (`src/lib/mealTheme.ts`). Settings: teal band with decorative circles, profile photo uploader.
  - Water page (session 18): one card with a glass human figure that fills with water, the percentage and amounts, add buttons (150/250/500 ml, custom) and 250 ml glasses; below it a "Your water goal" card that explains the number, and a droplet timeline of entries.
  - Analytics: icon headers, tinted chart areas, labelled dashed target lines, the average of fully logged days, donut with the week's macro kcal in the centre, numbered "This week" insights.
- Decorative helpers `.deco-dots`, `.deco-ticks`, `.deco-stars`, `.wave-drift`, `.tap`; all motion is off under `prefers-reduced-motion`.
- `/hero-demo` shows the hero-ascii component added on request (signed-in only).
- Session 8: no sparkle icons anywhere (chef's hat where an icon is needed). New entry points to the assistant: an "Assistant" item in the desktop sidebar and a chat button in the dashboard header (the header button was replaced by the floating button in session 9). The phone tab bar keeps its 5 tabs.
- Session 9 UI changes:
  - **Logo:** green apple mark (replaced by the Vital ribbon mark in session 10).
  - **Phone bottom bar:** frosted light-blue glass with a navy active pill, matching the chat (replaced in session 15); hidden on `/assistant`, where the chat is full screen on phones (`AquaShell` is `fixed inset-0` below `md`, with safe-area padding).
  - **Floating assistant button** (`src/components/assistant/AssistantFab.tsx`): the `DropBot` alone, gently bobbing; a "Need help? Ask anything!" bubble 4 s after a page opens, then every ~45 s, for 6 s, while the bot waves. Reduced motion: no bob, the bubble only fades.
  - **Chat:** the "Ask anything" textarea has no border or outline of its own (`.aqua-input`; an unlayered `:focus-visible` rule had been beating Tailwind's `focus:outline-none`); the pill keeps a focus ring. Quick actions are one dropdown (`QuickMenu` in `AssistantChat.tsx`: Check my nutrition, Get tips, Track water, the suggested questions), keyboard and outside-tap handling, the chat blurs behind it. Camera and gallery buttons in the input (photo estimate card, §4.7).
  - **Log page:** no list until the user types or picks a cuisine/food-group chip (recent foods still show); "Ask AI" button inside the search bar (§4.7).
  - **Dashboard "Today's summary":** a motivational sunrise card (burnt-orange gradient since session 15, trophy badge): a headline that reacts to the day, "today's wins" tiles (meals x/4, water %, energy %), the fibre/iron/calcium badges in white, a daily "boost" line (original lines, rotating by date), and a "Fill my gaps" / "Open Gap Radar" button. No sparkle icon (removed at the user's request).
- **Assistant page, "aqua" theme** (session 8; only on `/assistant`): `.aqua`, `.glass`, `.droplet`, `.aqua-in`, `.aqua-dot` in `globals.css`; `src/components/assistant/AquaShell.tsx` (full-height frame, header with back / logo / "Your Nutrition Assistant" / new-chat, decorative droplets, and the `DropBot` water-drop robot avatar as an SVG). Navy user bubbles, white glass assistant bubbles, replies' "- Label: detail" bullets drawn as icon rows, a "Get tips" bubble ending in a navy link (since session 10 "Log food →" to `/log`; it used to point at the removed `/radar`), quick actions (Check my nutrition, Get tips, Track water, More; icon over label on phones; since session 9 a single dropdown in the header), "Ask anything…" pill with a round send button (since session 9 with camera and gallery buttons). The set-up and consent screens use the same frame.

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
- **Ask AI in the Log search** (session 9): `interpretFoodText` (gemini.ts) splits free text ("2 dosa, coconut chutney and a chaya") into foods with quantity, portion and alternative search names (JSON schema, zod-checked). Each food is then matched in the **local catalogue** with `rankedFoods` (up to 3 matches with default serving and kcal), so nutrients never come from the AI. Tapping a match opens the serving picker with the quantity filled in. Only the typed text is sent. Without a key the button is hidden; without consent it links to Privacy & data.
- **Food photo recognition** (session 9): camera (`capture="environment"`) and gallery buttons in the chat input. The browser shrinks the photo to ≤1280 px JPEG (original sent if it can't decode, e.g. HEIC) and keeps a 320 px preview. `analyzeFoodImage` checks the real type from the file's bytes (JPEG/PNG/WebP/HEIC) and the 5 MB cap, then `analyzeFoodPhoto` (Gemini Vision, JSON schema) returns up to 6 foods with portion, grams, kcal, protein, carbs, fat and fibre for the visible serving, a confidence level and a note; unclear or non-food photos return `recognized: false` and the chat gives tips. The card (`src/components/assistant/PhotoEstimate.tsx`) shows the photo, confidence, each food, a nutrient breakdown, amount (½× – 2×), meal and per-food tick boxes, and an estimate disclaimer. `logPhotoEstimate` saves the confirmed foods to today's log (`foodId` null, `estimated: true`, idempotent client keys); the log row's Edit explains these can only be deleted. A text summary stays in the chat history for follow-up questions. The consent screen now lists photos. Only the photo is sent to Google.

### 4.8 Food photos

**Current (session 16):** `foodPhoto(name, kind, category)` in `src/components/ui.tsx` asks `src/lib/catalogue/foodKinds.ts` which kind of food a name is, and shows `public/food/kinds/<kind>.webp` (640×480).

- `foodKinds.ts` is generated by `emit.py` in the user's `vital-photo-search` folder, next to the project. Order: exact Indian dish names, rules for the start of the name, rules for anywhere in the name, then the food group.
- Packaged products and recipes use only their name, never the food group. No match shows the icon tile.
- `public/food/kinds/sources.json` records the source page and licence of every file. `foodKinds.test.ts` checks that every kind has a file and every file a credit-free licence.
- The sign-in guard (`src/middleware.ts`) lets only `/food/kinds/<name>.webp` through, so the image optimiser can read the photos.
- Some dishes borrow a close photo because no free one was found (list in session 16).

**Earlier version (session 9), no longer used by the app.** `foodPhotos.ts`, `public/food/items/` and `npm run photos:audit` are still in the repository:

- **Problem found:** `FoodThumb` showed one of 20 category photos for every food, so most foods showed a different food (every fruit the same apples-and-bananas photo, every curry an egg curry).
- **Display now:** `foodPhoto(name, kind)` in `src/components/ui.tsx` looks the food up in `src/lib/catalogue/foodPhotos.ts` (generated; key = `foodPhotoKey(name)`). No verified photo → the existing icon tile. `CATEGORY_PHOTO` was removed. The dashboard's decorative banners (sadya, "Start strong!" etc.) are not tied to a food and stay. Nutrient data and food rows are untouched.
- **Pipeline** (`scripts/food-photos.ts`, `npm run photos:audit`): Gemini writes search phrases → Wikimedia Commons search (real photos ≥ 400 px, licences CC0 / public domain / CC BY / CC BY-SA, maps, logos, drawings etc. skipped) → each candidate is cropped to the exact 640×480 JPEG that would ship and verified by Gemini (verdict "exact", confidence ≥ 0.8) → then a second, adversarial audit (main subject? right variety and form? no text/diagram, people or several dishes?). Accepted files go to `public/food/items/` with author/licence in `public/food/items/provenance.json`; a report is written to `docs/FOOD_PHOTO_AUDIT.md`. Decisions are cached in `scripts/food-photos.cache.json` so runs resume; failed searches are retried, not recorded as "no photo"; Commons/Gemini rate limits are waited out.
- **Human review:** `scripts/food-photos.review.json` lists photos a person rejected for a food; they are deleted and never accepted again. `--audit-existing` re-checks earlier acceptances with the audit step.
- **Scope:** the 141 curated foods plus every food in a meal log or suggestion (140 unique names). USDA reference foods that were never logged are not checked and show the placeholder.

### 4.9 Personalised workouts (session 10)

- **Where:** `/workout` (today), `/workout/profile` (fitness questions; `?setup=1` on first visit), `/workout/history` (records and analytics; `?date=` opens a day, `?month=` changes the calendar). Nav: "Workout" (dumbbell) replaced "Suggestions" in the same position in the phone bar and the sidebar. The dashboard's "Next meal" suggestion card became a **Today's workout** card (set-up prompt, progress bar, start/continue button).
- **Profile inputs:** goal (weight loss, weight gain, muscle building, strength, general fitness, endurance, maintain), experience, minutes per session (10–60), days per week (2–6), equipment (chair, dumbbells), limitations (knee, back, shoulder, wrist, ankle, hip, no jumping, no floor work, heart condition, pregnancy). Age, sex, weight, height, goal weight and activity level come from the existing **body profile** (`/body`), which is unchanged; when they are missing the page links there. If no fitness goal is stored yet, it is guessed from the body profile's weight goal.
- **Engine** (`src/lib/workout/engine.ts`, pure, unit-tested):
  - Safety filters first: limitations exclude exercises that load that joint, or are high impact, floor-based, or (for heart / pregnancy) breath-holding or inverted. Low impact is forced for age 60+, BMI 30+, special needs, heart, pregnancy and "no jumping". Beginners stay at difficulty 1 (sedentary non-advanced users too); intermediate ≤ 2.
  - Training days are capped by experience (beginner 4, intermediate 5, advanced 6), with Sunday always a rest day plus spaced rest days.
  - Each goal has its own split rotation (full body, upper/lower, cardio + core, circuits, endurance) and prescription (sets, reps or seconds, rest); intensity rises one step after two good weeks (≥ 75 % done).
  - Each day is warm-up, main and cool-down, fitted to the time budget (sets are reduced before exercises are dropped). The user id and date seed the choice, so people with the same answers still get some variety.
  - The plan explains itself ("Why this plan") and shows cautions.
- **Plan lifecycle** (`src/lib/workout/data.ts` → `ensureCurrentWeek`): one plan per user per Monday-start week. A profile **fingerprint** (answers, body data, progression step, engine version) is stored; when it changes, the old plan is marked superseded, untouched sessions from today on are replaced, and past days and anything already started are kept. An in-process lock and the unique `(userId, date)` index stop duplicate plans.
- **Programs and customizing (session 19):** `programs.ts` (6 programs; the one a user follows is in `WorkoutProgram`) and `custom.ts` (a user's own weekdays, in `WorkoutCustomDay`). Without a row in either table the plan is the automatic one. See session 19.
- **Exercise library** (`src/lib/workout/exercises.ts`, and `exercises-more.ts` since session 19): 41 exercises at first, 85 now, each with target muscles, difficulty, impact, MET, equipment, instructions, common mistakes and safety notes, plus **its own keyframe animation** (`figure.ts`, forward/inverse kinematics on a 2D skeleton). `ExerciseAnimation` plays it (requestAnimationFrame; pauses off-screen; with reduced motion it shows still numbered key poses instead). The figure is a **3D athlete** (`lift3d.ts` lifts the skeleton into 3D, `model3d.ts` draws it with three.js; `Figure3D.tsx` for the live, draggable tutorial and `FigureStill` for thumbnails), with the 2D SVG athlete (`render.ts`) as the fallback. Woman or man: the "Demo athlete" switch on `/workout` (cookie `vital_demo`), else the body profile's sex, else the woman. No image or video files; three.js is the only new dependency. The catalogue is synced to the `Exercise` table so workout rows have a foreign key.
- **Tracking:** the player (`WorkoutPlayer.tsx`) runs full screen: session clock, pause/resume, per-set logging, a reps stepper, a countdown for timed moves (switching sides for per-side moves), a rest timer (+15 s / skip), the how-to sheet, skip, previous/next and finish, plus the screen wake lock and a vibration cue. Exercises can also be ticked off from the list. Active time is counted on the server from `lastResumedAt`; a session left running for 15+ minutes auto-pauses, credited with 5 minutes.
- **Stats** (`src/lib/workout/stats.ts`): a workout day counts as done when completed with at least half its exercises; rest days never break a streak; today's unfinished workout doesn't break it. History shows current/longest streak, totals, a weekly-minutes bar chart (single hue, hover/focus tooltips), daily records, a month calendar heatmap (one sequential brinjal ramp; rest and missed days carry an icon, not just a colour) and monthly stats.
- **Privacy:** every query filters by `userId`; actions refuse other users' rows (tested). Workouts are included in the JSON export, "Delete all logs" deletes workout plans and sessions (the fitness profile stays), and account deletion cascades.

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

### Session 9: logo, photo logging, Ask AI, verified food photos (21 Dec 2026)

No schema change, no migration, no re-seed. Not yet committed to git.

- **Started `npm run dev`** (the user typed "npm rum dev").
- **New logo** from the user's image (`Gemini_Generated_Image_b46bed1cca0f5591.png`): apple mark in `LogoMark` and `public/icon.svg`, checked by rendering it with sharp.
- **Bottom bar** restyled to the chat's water theme; later **hidden inside the chat**, which became full screen on phones.
- **Chat input:** removed the inner border/outline so it blends into the pill (cause: unlayered global `:focus-visible` CSS beat the Tailwind utility).
- **Floating assistant button** replaced the dashboard header icon; the backing circle was removed on request; the periodic "Need help? Ask anything!" bubble added.
- **Ask AI in the Log search** (§4.7). Live check: Gemini split "2 dosa, coconut chutney and a chaya" into 3 foods, and the catalogue matched Plain Dosa, Coconut chutney and Tea with milk.
- **Log page** shows results only for a search or a chosen group.
- **Chat quick actions → one dropdown**, chat blurred while it's open. Later the user reported the dropdown buttons did nothing. Cause: the header and the chat area were both `z-10` and the chat came later in the DOM, so it covered the dropdown; taps hit the chat, the outside-tap handler closed the menu and the item never ran. Fix: header `z-20`. Confirmed in headless Chrome with a hit test (before: tap lands on the chat; after: on the item). Also added: a "wait for the current reply" note while busy, touch feedback, `overscroll-contain`. New test `src/components/AssistantChat.test.tsx` (7 tests) clicks every item.
- **Food photo recognition** in the chat (§4.7). Live check with the real key: an idli plate → Idli, Sambar, Coconut chutney with portions and nutrients; the app logo → "not food" with a reason.
- **Motivational "Today's summary" card**; its sparkle icon then removed on request.
- **Food photo audit** (§4.8). First run: 85 foods; a manual look at all 72 accepted photos found 13 wrong (e.g. "Cavendish banana from Maracaibo" accepted as Banana (Nendran), sardines as mackerel fry, boiled chickpeas as roasted chana, a labelled diagram for boiled egg, a prize table for potato). Those went into the review file and the second audit step was added. Second run (`--audit-existing`): 6 of the 60 earlier photos failed the audit and were removed; it then continued with the remaining foods, slowed by Gemini and Commons rate limits. At the time of writing: 98 of 140 foods decided, 76 with a verified photo. Still to do: finish the run, look at every newly accepted photo, update `public/food/CREDITS.md`.
- **Rename to "StayHealthy"**, then fully reverted at the user's request (checked against git: every renamed-only file is identical to the last commit). The one kept change: the Log page's "Ask AI" uses a robot icon instead of a sparkle, per the no-sparkles rule.
- **Questions answered:** how to control this Claude Code session from a phone (`/remote-control`, then the Claude app's Code tab or the QR code); how to use the app on a phone for free (same Wi-Fi at `http://<PC IP>:3000` + "Add to Home screen"; noted that the Wi-Fi is a Windows "Public" network, which may block the phone, and that the session cookie is `secure` in production, so `npm start` over plain http on the LAN would break login; a free Cloudflare Tunnel was offered only with the user's OK; SQLite rules out free always-on hosting; Prisma/sharp don't run on Android). Nothing was changed for deployment yet.

### Session 10: Suggestions page replaced by personalised workouts (22 Dec 2026)

One additive migration; no re-seed. Committed and pushed at the end of the session (commit `d200a2e`).

- **Started `npm run dev`** (it was stopped for `prisma generate` and the production test run, then restarted).
- **Database:** backed up `prisma/dev.db` to `prisma/dev.db.bak-before-workout-2026-12-22`. Then added migration `prisma/migrations/20261222100000_workouts/migration.sql` (generated with `prisma migrate diff`; only `CREATE TABLE` / `CREATE INDEX`), applied with `prisma migrate deploy`, and ran `prisma generate`. New models:
  - `FitnessProfile` (one per user)
  - `Exercise` (id = slug)
  - `WorkoutPlan` (week, fingerprint, active/superseded, notes, cautions)
  - `WorkoutSession` (one per user per day, with status and the timer fields; `@@unique([userId, date])`)
  - `WorkoutExercise` (prescription and progress: sets, reps/seconds done, status)

  The brief's `WorkoutProgress` and `WorkoutHistory` are not separate tables: progress lives on `WorkoutExercise` and `WorkoutSession`, and past sessions are the history (this avoids duplicating data). No existing table or row was changed or deleted.
- **Workout module built** (§4.9): engine, 41 animated exercises, pages, player, dashboard card, history and analytics.
- **Suggestions removed:**
  - Deleted `src/app/(app)/radar/`, `src/app/actions/suggestions.ts`, `src/components/SwapActions.tsx`, `src/lib/engine/swap.ts`, the unused config constants and candidate loaders in `src/lib/data.ts`, and the Smart Swap unit tests. `UserPrefs` moved into `data.ts` (the Assistant still uses it).
  - Dashboard: dropped the "Next meal" card and the "Planned, not yet eaten" list. The encouragement banner now opens `/log` for the next meal, and the summary button opens Analytics.
  - Nav, landing-page feature card and example, Assistant link, and the settings/onboarding/admin copy that mentioned suggestions were updated. `/radar` now returns 404.
- **Shared formatting** (`src/lib/workout/format.ts`) holds `clock` and `prescriptionText`, so server pages don't import from client components.
- **Test scripts updated:**
  - `scripts/actions-test.ts`: the Smart Swap steps were replaced by a workout flow (setup redirect, validation, plan with a knee limitation, start / set / complete / pause / reload / skip / undo / double tap / finish, history, profile change keeping started days) and a cross-user check on workout actions. The account-deletion check now covers workouts.
  - `scripts/smoke-test.ts`: `/radar` is 404, the nav shows Workout, engine checks on the demo user's body data (different goals → different plans, rest days, limitations).
  - Three older checks had gone stale after the session 7 redesign and were updated to the current page text: the "Not logged" label, the day-total label, and the personal editor (which no longer takes a weight).
- **Lint config:** `.next-verify/**` added to the ESLint ignores (`npm run lint` was scanning that build folder).
- **Exact Gemini limit messages** (user request): when Gemini returns 429, the chat (and Log's Ask AI) now says which limit was hit, read from Google's `QuotaFailure` / `RetryInfo` details (`describeQuota` in `src/lib/ai/gemini.ts`). It names per minute or per day, requests or input tokens, free tier or not, the model and the limit size, plus the wait time. A daily limit says it resets at midnight Pacific time with the hours left, and suggests `GEMINI_MODEL` or billing. If Google sends no details, its own first sentence is shown with the retry time. NutriTrack's own per-user cap now says "30 requests per 10 minutes" with the exact wait. 7 new tests in `src/lib/ai/gemini.test.ts` (113 tests in total).
- **Date picker on Home** (user request):
  - The day switcher's date label now opens a month calendar (`src/components/DatePicker.tsx`, used by `DateSwitcher` in `ui.tsx`, so the Water page gets it too). The ‹ › arrows stay.
  - Future days are disabled (logs can't be written ahead); the next-month arrow stops at the current month.
  - Days with food logged (Home) or water logged (Water) show a chilli dot; the data comes from one `distinct` date query covering about a year. Today is ringed and the selected day filled.
  - "Yesterday" and "Today" shortcuts.
  - Keyboard: Enter opens it, arrows / PageUp / PageDown / Home / End move between days, Enter picks, Escape closes and returns focus. An outside tap also closes it.
  - Checked in headless Chrome as the demo user (no data changed): opens at 390 px and 1280 px without overflow; 7 dotted days and 9 disabled future days in December; a click moved to `?date=2026-12-15`; keyboard ← ↑ Enter moved to `?date=2026-12-07`; Escape closes it. tsc, lint and 119 tests pass.
- **3D exercise animations** (user request: "change the workout animation into a 3d model"):
  - New dependency **three** (+ `@types/three`, dev), loaded lazily with `import()` so it isn't in any page's first load (`/workout` first load stays 150 kB).
  - `src/lib/workout/lift3d.ts` (pure, tested): lifts the existing 2D keyframe skeleton into 3D joints. Side-view exercises keep their x/y and spread near/far limbs across the body (shoulder and hip widths per athlete); front-view ones turn their sideways spread into the body's left/right with feet pointing forward. All 41 hand-made animations are reused unchanged.
  - `src/lib/workout/model3d.ts` (browser only): a three.js scene with the 3D athlete in the user's art style (navy body, orange tank top and shorts, neon waistband / wristband / soles; woman with ponytail and neon tie, man with short hair and broader build), tapered limb segments, ellipsoid torso, head with nose, ears and hair, dumbbells, the wall / box / mat props, hemisphere + key + rim lights, soft floor shadow, and a camera that frames the whole movement. Working limbs get a neon outline glow. One shared off-screen renderer makes the still images (cached per exercise, frame and athlete).
  - `src/components/workout/Figure3D.tsx`: `Figure3D` (live tutorial canvas; drag to turn, "Reset view") and `FigureStill` (3D still as an image). Both show the 2D figure until three.js has loaded and keep it when WebGL isn't available. Used by the tutorial sheet, the workout player, today's exercise list, the paused step strip and the Home workout card. Reduced motion still shows the step strip, not movement.
  - Fixed during testing: orbit-control "change" events re-rendering recursively (crashed the sheet); now only a real drag counts and redraws are batched per frame.
  - Checked: all 41 exercises rendered in 3D at 3 points of the movement for both athletes in headless Chrome (SwiftShader WebGL) and reviewed; on the real `/workout` page (throwaway user, deleted afterwards) the 10 thumbnails and 4 step stills are 3D renders, the tutorial canvas plays, dragging turns it and shows "Reset view", no console errors. 2 new tests (finite 3D joints for every frame of every exercise for both athletes; side/front lifting geometry). tsc, lint, 121 tests and `next build` pass.
  - Limitations: the 3D body is built from simple shapes (not a sculpted, rigged character model), so it is smoother than the 2D figure but still stylised; the movement depth comes from the 2D animations, so limbs move in one plane per exercise.
- **Demo athletes from the user's art** (`female charecter.png`, `male charecter.png`):
  - The thin stick figure was replaced by a filled athlete in that style (`src/lib/workout/render.ts`), drawn on the same skeleton, so all 41 animations keep working.
  - Shared look: navy body (far-side limbs darker), orange tank top and shorts, neon waistband, wristband and shoe soles with laces, a face profile with a nose.
  - **Woman:** ponytail with a neon tie, fuller bust and hips, shorter shorts. **Man:** short flat hair, broader shoulders and back, longer shorts.
  - Working muscles get a soft neon glow instead of red limbs, so they don't clash with the orange clothes.
  - When the hands are behind the head, the head is drawn over them.
  - **Which athlete:** the user's pick from a "Demo athlete: Woman / Man" switch above today's exercise list (cookie `vital_demo`, one year; server action `setDemoCharacter`), else the body profile's sex, else the woman. A cookie means no database change. The pick reaches the list thumbnails, the tutorial sheet and the player through `CharacterContext`, and the dashboard card through a prop.
  - Checked: contact sheets of all 41 exercises × both athletes; the real page at 390 px (list, tutorial sheet, switching to Man, which survives a reload); 3 new renderer tests (119 in total); tsc, lint and a production build.
- **Chat showed only "Not answered" on the phone** (user screenshot `chatbot error.jpeg`):
  - The server log showed the real cause: Gemini's **daily free-tier limit** (500 requests per day for `gemini-3.5-flash-lite`, retry in about 1 h 36 min).
  - It was mapped to "unknown" because inside the Next.js server bundle the SDK's error failed `instanceof ApiError`. Errors are now recognised by shape too (status property, or the `"code"` in Google's JSON body) in `apiErrorOf`; the 500/503 retry uses the same check.
  - The daily-limit message now uses Google's own retry delay ("in about 1 h 36 min"); the Pacific-midnight estimate is only the fallback.
  - The chat now shows the reason **inside the failed message bubble**, under "Not answered", instead of only in a banner above the input that could be missed.
  - Verified end to end on the dev server with the quota really exhausted (390 px headless Chrome, throwaway user): the bubble reads "Gemini free-tier limit reached: 500 requests per day for gemini-3.5-flash-lite. Today's quota is used up; it resets at midnight Pacific time (in about 89 minutes)…". Tests: 116, including 3 built from the exact logged error.
- **Renamed to Vital and new logo** (user request):
  - The mark was cut out of the user's image with sharp: each pixel was unmixed against the paper colour into pure navy or green with a soft alpha edge; the "VITAL" text and Gemini's corner badge were left out.
  - Outputs: `public/brand/vital-mark.png`, `favicon-32.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, and a new `src/app/favicon.ico`. The old `public/icon.svg` apple was deleted.
  - `LogoMark` puts the mark on a light tile (it would vanish on the aubergine sidebar); `Wordmark` shows "VITAL" and "HEALTH & FITNESS".
  - Every visible "NutriTrack" was changed to "Vital": page titles ("… · Vital"), the manifest, the landing page, auth pages, the Assistant ("Vital Assistant", Gemini's instructions, which also no longer mention the removed Meal suggestions), the disclaimer, reminders and the export filename (`vital-export-…json`).
  - The middleware matcher now lets the new icon files through without a login.
  - The landing page's line about picking the next meal (the removed feature) now mentions daily workouts.
  - Checked: tsc, lint, 113 tests, smoke test on the dev server, and headless screenshots of the landing page, sign-in, dashboard (sidebar and phone header) and Assistant; all icon URLs return 200.
- **Screenshots** (throwaway user, then deleted) caught one chart problem: the weekly chart's axis labels overlapped the bars and the gridlines didn't line up on phones. The chart was rebuilt with a separate plot area and label row.
- **Pushed to GitHub** (user request): sessions 9 and 10 in one commit, `d200a2e` "Vital: workouts with 3D demos, rebrand, date picker, Gemini limit messages" (177 files), pushed to `main` at https://github.com/roshanantony3562/NutriTracker. Checked before committing: `.env`, `prisma/*.db`, the database backup and build folders are git-ignored; no API key or personal email in the committed files. `public/food/items/` (76 photos, about 4 MB) is included with its licence file.

### Session 11: security audit and hardening (23 Dec 2026)

Full report, with every finding, test result and remaining risk: [`SECURITY_AUDIT_REPORT.md`](SECURITY_AUDIT_REPORT.md).

- **Method:** `scripts/security-test.ts` (`npm run test:security`) was written first and run on the original code (25 failed checks), then after the fixes (92/92). User isolation and admin checks already held.
- **Sign-in:** attempts are counted before the password check; `X-Forwarded-For` is ignored unless `TRUSTED_PROXY_HOPS` is set; sign-ups are limited; bcrypt cost 12 with upgrade at sign-in; common passwords refused; signing out ends every copy of the session (all devices).
- **Demo logins** are refused in production unless `DEMO_LOGINS=true`.
- **Middleware:** nonce-based CSP, cross-site write check, per-user request limits; it now also covers `/food/<id>` pages. The root layout is `force-dynamic` because of the nonce.
- **Input and output:** id checks, body limits, photo type checked by content, `no-store` on API JSON, no raw error text, safe `?next=` handling.
- **Dependencies:** Next.js 15.5.31 and npm overrides; `npm audit` went from 6 to 0.
- **Not changed:** UI, database schema, food data, nutrition calculations, existing tests, Git history.
- **For the user:** change the seeded admin password, revoke the old GitHub token, turn on GitHub secret scanning.

### Session 12: SQLite to PostgreSQL on Supabase, live on Vercel (23 Dec 2026)

- Database moved to Supabase PostgreSQL (Tokyo). `scripts/migrate-sqlite-to-postgres.ts` copied all 67,350 records in 23 tables in one transaction and compared every value before saving. The SQLite file and its backups were not changed.
- One PostgreSQL baseline in `prisma/migrations`; the old SQLite migrations are kept in `prisma/migrations-sqlite`. Row level security is on and Supabase's web API roles have no access. Sign-in is still the app's own bcrypt + JWT.
- Search ignores case explicitly and lists sort as before: 91 of 91 compared app results were identical on SQLite and Supabase.
- Sign-in, sign-up, assistant, parse and export limits are stored in the new `RateLimit` table, because Vercel runs several instances.
- Photos: 4 MB maximum (Vercel refuses larger requests).
- Seed, `db:migrate` and the HTTP tests refuse to run against a database that isn't on this computer.
- Tests on local PostgreSQL: unit 146/146, smoke 55/55, security 92/92, actions 59/60 ("history lists the day" also failed before the migration).
- **Pushed** to `main` after the user's review and approval (`1f4cc11`, `9b5fb6f`), checked for secrets first.
- **Deployed** to Vercel (project `vital-health-fitness`). Settings are production-only variables, with a new sign-in secret. The project isn't connected to GitHub, so a push doesn't update the live site.
- **Live test** with two temporary accounts, deleted afterwards: all checks passed (results in section 6).
- The user's local folder stays on the SQLite version (`c5d44b5`), so local and live data are separate.

### Session 13: realistic workout demos, admin exercise library, 3D skills (24 Dec 2026)

Built on branch `workout-3d-upgrade` from the SQLite version (`c5d44b5`), merged into `main` (`0eb6f4b`) and **deployed to Vercel** the same day. Supabase needed no change: no new tables or columns.

- **Movement:** all 41 exercises rebuilt with their own keyframes (`exercises.ts`), solved on a full skeleton (`rig.ts`): joint limits, planted feet and hands, seamless loops, captions in step with the instructions. `motion.test.ts` checks this for every exercise.
- **Athletes:** one smooth skinned body per athlete (`body3d.ts`, `athleteShader.ts`), made in code. The look follows the user's two reference videos: woman in a coral top and charcoal leggings, man in a white T-shirt and khaki shorts. The videos are still poses filmed from all sides (no exercise movement, no model files), so they are a visual reference only and are not shown in the app.
- **Viewer:** Front, Side and Back buttons, drag to turn, pause and reset. Changing the view never interrupts the movement.
- **Own characters:** a rigged `.glb` can replace either athlete through `src/lib/workout/models.ts`; see [`workout-models.md`](workout-models.md). None was included in this session; session 14 added two.
- **Admin:** `/admin/workouts` lists every exercise with search, filters and the full tutorial. Other users are sent to their dashboard. It shows no user's plans or logs.
- **Tests:** the smoke and security scripts cover the new page. The smoke script now signs sessions with the current session version; before, it failed once the admin had signed out.
- **Bug found and fixed before release:** the admin page bundled `actions/workout.ts` through the athlete switch, so Next.js could forward a workout save sent from another page to the admin-only page, which refused it. The switch now has its own file, `actions/demoCharacter.ts`. Keep `actions/workout.ts` out of admin pages.
- **Removed:** the unused `lift3d.ts` and its two tests.
- **Claude Code skills** (on the user's computer, not in this repository): 28 three.js skills from `emiliodominguez/threejs-skills`, and the plugins `threejs-webgl`, `react-three-fiber`, `gsap-scrolltrigger` and `blender-web-pipeline`. A test project confirmed that React Three Fiber 9.8, Drei 10.7 and GSAP 3.15 build with the app's versions. None were added to the app: it stays on plain three.js, which is lighter.

**Next steps:** see session 14.

### Session 14: stuck-save fix, realistic characters (24 Dec 2026)

**Stuck-save fix (`bbfbcc8`, live; no database change)**
- **Bug:** after some seconds on a page, a save could be stored while its button stayed grey until something else redrew the page. First seen when marking an exercise done.
- **Cause:** the React built into Next.js 15.5.31 can suspend the page update after a server action and miss the signal that its data arrived. No newer Next.js 15 exists; version 16 is a major upgrade and was not tried.
- **Fix:** `src/components/saving.tsx`. While a save is pending, an invisible component (`SaveNudge`, in the root layout) redraws every 250 ms, so React looks again. Every screen that saves uses it. For new code: `useSaving` instead of `useTransition` for server actions, and `useNudge(pending)` next to `useActionState`.
- **To reproduce the old bug:** new account, finish the workout setup, stay on `/workout` for 12 s without reloading, mark an exercise done.

**Realistic characters (`cb1150b`, live; no database change)**
- A rigged woman and man from Microsoft Rocketbox (MIT licence, notice in `public/models/LICENSE.txt`) now perform all 41 exercises: `public/models/female.glb` (1.3 MB) and `male.glb` (1.0 MB), loaded only when a demo needs them.
- The built-in athletes stay as the fallback if a file can't load.
- `gltfAthlete.ts` leans bodies with shorter arms until the hands reach the floor, wall or bench; the camera framing follows the character's height.
- **User decision:** no red glow on the working muscles for these characters. The target muscles are still listed with each exercise.
- Known limits: the woman sits low in the forearm plank, both lean back at the top of dips, and her loose trousers partly hide the leg position.

**Next steps**
1. Decide whether to turn off the overlapping `threejs-webgl` and `react-three-fiber` plugins.

### Session 15: new look, responsive layouts, side menu (28 Dec 2026)

App code `ec60706`, live. Look and layout only: no change to the database, API, sign-in or calculations.

- **Landing and sign-in:** the user's gym photo behind the hero (black shade), the page dark to the end, drawn feature icons; login, sign-up and "not found" on a second gym photo with a smoked-glass card.
- **Responsive:** tablet, laptop and large-monitor layouts for every page (icon rail from 768 px, full sidebar from 1280 px, content up to 96rem, larger type from 2200 px).
- **Side menu** (`NavMenu.tsx`): a hamburger on phones and tablets opens every page plus Log out; from 1280 px it shrinks the sidebar and remembers the choice in the `vital-nav` cookie. The assistant screen keeps its back button instead.
- **Colours:** purple was first replaced by black and charcoal; the user corrected that to several matching colours: teal shell, blue workout and dinner cards, green coach card, burnt-orange summary, a colour per page in the navigation.
- **Glass theme** (`glass.css`, `GlassLens.tsx`): clear cards over a soft coloured light, floating glass sidebar and tab bar. Only floating parts blur, to stay fast; solid surfaces when the device asks for less transparency.
- **Phone tab bar:** one liquid drop squashes, leaps to the tapped tab with a joined tail and settles in about 0.6 s; off with reduced motion.
- **Menu icons** (`NavGlyphs.tsx`): drawn for Vital, one coloured part each. The phone tab bar still uses the icon library.
- **Smaller:** one hover style for mouse users, the "Log Breakfast" button on one line, equal side padding on the landing page.

**Going back**
- Glass theme only: in `src/app/layout.tsx` remove the `glass.css` import, the `GlassLens` import and `<GlassLens />`. Nothing else depends on them.
- Older states, on the user's computer only (not on GitHub): `git log refs/backup/before-glass`, `before-multicolour`, `before-liquid-tabs`, `before-menu-icons`.
- Live site: the deployment before this one is still on Vercel and can be promoted again.

**Next steps**
- Find the cause of the rare React #418 page-load error (section 7).
- Settle the licences of the two gym photos (section 7).
- Try the tab animation and the glass on a real phone.

### Session 16: home cards, assistant, laptop layout, photo cropping (29 Dec 2026)

App code `a1da7a2`, `3090124` (food photos, profile banner), then `01d00d0` (Indian foods, typo-tolerant search, bug round), all live. No change to the database, sign-in or calculations; Supabase needed no migration.

- **Home:** Calories and Meals share one card with the Log Food button; Water sits above the banner; Workout is above Weight. From 1024 px the columns end level. Phone order: Calories, Meals, Water, banner, Nutrition, Workout, Weight, Summary.
- **Assistant:** the chat page uses the same colours and cards as the other pages.
- **Navigation:** the amber glass drop now leaps in the hamburger menu and in the laptop sidebar, full and slim (`SideList` in `AppNav.tsx`). Off with reduced motion.
- **Laptop layout:** the shorter column follows the scroll on the workout, body and weight pages (`FollowScroll.tsx`); Settings is levelled. Phone and tablet screenshots were identical before and after.
- **Workout:** the demo figure follows the sex in the body profile (`getDemoCharacter`). The switch, its cookie and `actions/demoCharacter.ts` are gone. The "This week" card has drawn icons (`WeekGlyphs.tsx`).
- **Profile photo:** one upload button instead of three, then a crop window: drag, slider, pinch, wheel or arrow keys (`PhotoCropper.tsx`, `lib/crop.ts`). It sends a square of at most 512 px. The same file can be picked again after a failed try.
- **Smaller:** hand cursor on every Log out button, one password eye in Edge on the sign-in forms, "Designed and developed by Roshan Antony" in the landing footer.
- **Supabase keep-alive:** a Windows scheduled task on the user's PC, "Vital Supabase keep-alive", makes one read-only query a day (12:00, after sign-in, and after a missed run) so the free project isn't paused. It lives in `%LOCALAPPDATA%\VitalKeepAlive`, not in this repository, and can't run while the PC is off.

**Food photos (live, `3090124`)**
- Every one of the 12,792 built-in foods has a photo: 447 kinds, 428 files, about 18 MB. Every picture was looked at. Sources: Wikimedia Commons and Openverse, CC0 or public domain only.
- Borrowed photos (close, not the exact dish): achappam (flower-shaped cookie), paneer tikka (paneer butter masala), paneer bhurji (matar paneer), curd rice (ven pongal), lemon rice (tamarind rice), erissery (kalan), kappa and fish curry (fish moilee), meen pollichathu (fried fish), ela ada and kozhukatta (modak), pathiri (tortillas), tomato chutney (tomato sauce), beans thoran (broccoli thoran), parippu vada (batata vada), sukhiyan (ulundu vada), besan chilla (thin pancakes), palada pradhaman (suji kheer), duck and prawn roast (Thai curries), kadala and koottu curry (pindi chana), soya pulao (black chickpea pulao), black chickpeas (white ones), jeera rice (shares ghee rice), mango lassi (lassi jug), milk powder (glasses of milk), lard (coconut oil jar). Beetroot thoran, olan, ragi porridge and soya chunks curry show the main ingredient.
- Weak photos: refried beans, upma, puttu, egg bhurji, egg sandwich, salsa. The egg sandwich photo is used by 100 foods, including some chicken sandwiches.
- The browser check found every photo blocked: the sign-in guard only let `.jpg` files through. Fixed for `/food/kinds/*.webp` only, with a test.

**Indian search names (live, `01d00d0`)**
- 1,049 shared foods got Indian names in `Food.localNames`, so "maida", "lauki" or "neymeen" find the US-named food. List: `src/data/indian-names.ts`; `npm run names:indian` previews, `-- --commit` writes. It only adds names and can be run again.
- `rankFood` gives a USDA food less for an Indian name, so dishes stay on top ("aloo": Potato, Aloo gobi, Aloo paratha).
- Left out because the US food is a different one: amla, bajra, makhana, rohu, pomfret, chana dal, jaggery.
- The script was also run on Supabase. Database copy from before: `D:\NutriTrack-Backups\nutritrack-before-indian-names-*.db`.

**Typo-tolerant food search (live, `01d00d0`)**
- "Bryani", "Chiken", "Porotta", "Dosai" and similar now find the food. Rules in `src/lib/catalogue/fuzzy.ts`: words match literally, by another spelling (a list plus a sound key), or by edit distance (1 error from 4 letters, 2 from 7). Order: exact, starts with, partial, other spelling, typing error.
- The shared catalogue's names are kept in server memory for 10 minutes (`query.ts`), so a search reads only the user's own foods and one page of rows. A user's own foods never enter that shared index. No database change, no new package.
- The Log food page shows "Did you mean", highlights the match and keeps pages it already fetched. The Ask AI search accepts other spellings but no typing errors.
- After an import script, a running server can take up to 10 minutes to find new foods.

**370 Indian foods added (live, `01d00d0`)**
- 317 Kerala foods (65 of them in a second round) and 53 everyday ones from the rest of India: `src/data/catalogue-kerala.ts`, loaded by `npm run import:catalogue` (only adds, safe to repeat). The local database now has 13,164 foods.
- Nutrition values are the project's own estimates for typical recipes, marked "Estimate". Calories are worked out from protein, carbs, fat and fibre. Iron and calcium are unknown.
- The Indian Food Composition Tables bar reuse without written permission, and the Indian Nutrient Databank on GitHub states no licence, so neither was copied.
- Photos: every new food borrows a photo of a similar food for now; a search for their own is under way.
- Also added on Supabase. Local database copy from before: `D:\NutriTrack-Backups\nutritrack-before-kerala-foods-*.db`.

**Bug round: 11 fixes (live, `01d00d0`)**
- **Log food:** a slow "Show more results" no longer replaces a newer search. Drinks show ml. Small portions such as 0.1 can be saved again. "Add to Diary" on a food page keeps the day and meal (`lib/diary.ts`).
- **Describe or speak:** uses the typo-tolerant search and reads "3 porotta with beef curry", "one and a half", "250 g rice" and up to 50 servings (`lib/engine/parse.ts`).
- **Own foods and recipes:** Edit and Delete on the food page (`/food/[id]/edit`). Logged meals keep their values. A food used in one of the user's recipes can't be deleted first.
- **Impossible values** are refused, such as 5,000 kcal in 10 g (`lib/nutrition/plausible.ts`).
- **Workout:** "Finish" with exercises left closes the player and shows "Finished early" in History. The streak rule is unchanged.
- **Forms:** name and email stay after a sign-up or login error, clearer messages, "mollusc" added to the allergens, "(MVP)" removed.
- No database change. Checks: 236 unit, smoke, actions, 102 security, and each fix tried in a browser on a copy of the database.
- **Not solved:** one page-load error on Home (React #418), seen once. It did not return in about 180 loads, and the cause is unknown.
- **Known, not changed:** at 360 px the weight box in the recipe form covers part of the ingredient name.

**Release `01d00d0` (29 Dec 2026, evening)**
- Tested on PostgreSQL before the deploy: 236 unit, smoke, actions and 102 security checks, and a rehearsal of both data scripts.
- Supabase: no migration. `import:catalogue` added 370 foods (13,164 rows in all) and `names:indian` gave 1,059 foods Indian names. The values of the 12,794 older foods are unchanged (compared by fingerprint).
- Live check: the first search took 1.3 s, later ones 0.3 to 0.5 s; 8 loads of Home without an error. The temporary test account was deleted.
- Backup from before: `D:\NutriTrack-Backups\supabase-before-indian-foods-2026-12-29_222531.json.gz`. It holds personal data: never commit it.

**Profile banner (live, `3090124`):** a picture banner behind the profile photo in Settings, in three crops (`public/brand/profile-banner*.webp`). The numbers in the picture are examples, not the user's own.

**Going back:** older deployments are still on Vercel and can be promoted again: `vital-health-fitness-2o4bwyyqv` (before `01d00d0`), `vital-health-fitness-l43h6cz5a` (before the food photos and banner), `vital-health-fitness-5rf9xuq18` (before session 16). On the user's computer only: `refs/backup/before-merge-1-2`, `before-assistant-restyle`, `before-laptop-layout`.

**Next steps**
- Replace the weak and borrowed food photos, egg sandwich first.

### Session 17: email verification, daily keep-alive job (30 Dec 2026)

**Daily keep-alive job (live, `bef2aba`):** Vercel calls `/api/cron/keep-alive` once a day (18:30 UTC, midnight in India) and makes one small database query, so Supabase isn't paused while the PC is off. It needs `CRON_SECRET`, which is stored only on Vercel. The Windows task still runs as well.

**Email verification at sign-up (live, `cf79ae7`)**
- The user asked that people can only join with a verified email, and chose a code sent through Gmail. The first version (session 7) was removed only because no app password had been set up; this time it is.
- New page `/signup/verify` with "Send a new code" and "Use another email". How it works and its limits: section 4.3.
- New package: `nodemailer`. New command: `npm run mail:check` tells whether Gmail accepts the settings, and sends nothing.
- `scripts/mail-sink.ts` is a small fake mail server, so the tests never send real email.
- Supabase: no change and no migration. Vercel: `GMAIL_USER` and `GMAIL_APP_PASSWORD` added as private production settings.
- Changing the Gmail account's password cancels its app passwords. Then create a new one, put it in `.env` and on Vercel, and deploy again; until then new sign-ups fail.

**Log food page:** the hint line about "Ask AI" was removed.

**Security review:** production packages have no known vulnerabilities, and no secrets were found in the Git history. Sign-up revealing registered emails is fixed by the change above. The other findings wait for the user's decision.

**Going back:** `vital-health-fitness-mddms33nl` is the deployment from before email verification.

**Next steps**
- Decide on the open security findings.
- Let the actions test handle a rest day.

### Session 18: the Water page's human figure (31 Dec 2026)

**Live, `1baeafa`.** The user asked for a human figure in place of the jar, then for a full redesign of the Water page and of no other page.

- **Figure:** it fills from the feet up: 25% reaches the lower legs, 50% the waist, 75% the upper chest, 100% or more the whole body. Any water at all shows at the feet.
- **Female or male:** follows "Biological sex" in the body profile. Male, "not specified" and no profile show the male figure (the Workout page shows the female one in those last two cases).
- **Look, settled over several rounds:** both stand relaxed with their arms close to the body, smooth inside. Tried and dropped at the user's request: spread legs, arms straight out, abs and chest shading, a muscular build. The final shapes follow two pictures from the user. Both look like stock art (one has a watermark), so the outlines were drawn anew and the pictures are not in the repository.
- **Animation:** wave layers, bubbles and soft light. Adding water raises the level, counts the numbers, fills the glasses and shows "+500 ml". It runs only when the saved data has changed, pauses when scrolled out of view, and is still with reduced motion.
- **Files:** `src/components/water/` (styles only in `hydration.module.css`, so no other page is affected) and `public/water/`. Each outline in `bodyPath.ts` belongs to its shading image: change them together.
- The add form shows a message when the server can't be reached.
- No new package, no database change and no migration. The server actions and the goal calculation are untouched.

**Going back:** `vital-health-fitness-fyu02ojz3` is the deployment from before this change.

**Next steps**
- Find the cause of React #418; there is now a way to trigger it (section 7).

### Session 19: more workouts, programs, customizing, hold to delete (31 Dec 2026)

**Live, `28ca390`.**

- **Exercises:** 85 instead of 41. New equipment choices: resistance bands and a pull-up bar.
- **Programs** (`/workout/programs`): Beginner Full Body, Fat Loss, Muscle Building, Strength, Core & Mobility, and Low Impact, 4 to 8 weeks each. The user asked for certified trainers' plans; those can't be copied without permission, so these are our own, written from the ACSM 2026 position stand and the WHO guidelines. No trainer has reviewed them, the page says so, and they must not be called certified. A program started on Thursday or later counts week 1 from the next Monday.
- **Demos corrected** after the user found faults: hands hold the pull-up bar; benches and chairs are drawn; bands go round the body; lying bodies rest on the mat. Incline push-up, chair dips, crunch, bicycle crunch, boxer step, cobra and downward dog were redrawn from written technique guides. The Russian twist has a front-angle camera, a slower turn and elbows that stay bent (about 50° to 80°). The renegade row was removed at the user's request; the one-arm bench row was added.
- **Customizing** (`/workout/customize`, optional): each weekday can be a training or rest day, with exercises added, swapped, removed and reordered, and sets, reps or time, and rest changed.
  - A customized day repeats every week, also during a program. The other days stay automatic, and nothing changes for people who don't customize.
  - Limitations, impact rules and equipment still decide which exercises can be used; harder than the user's level is allowed, with a label. If the profile changes later, unsuitable exercises are left out and the Workout page says so.
  - Days that have passed or were started keep their workout; the change begins next week.
- **Delete account:** press and hold for 3 seconds (mouse, touch, Space or Enter) instead of typing DELETE. Letting go or sliding off cancels. "Delete all logs" still asks for the word.
- **Database:** two new tables, `WorkoutProgram` and `WorkoutCustomDay`, both in the JSON export and deleted with the account. On `main` they are one PostgreSQL migration, `20261231200000_workout_programs_and_custom_days`, with row level security on. No new package.

**Release:** Supabase was backed up and the backup read back and compared, then the migration was applied, then `main` was deployed. All existing tables kept the same number of rows.

**Going back:** `vital-health-fitness-gdwgbzac1` is the deployment from before this change. The two new tables can stay; the older version doesn't use them.

## 6. Verification

**Session 19 (`main` version, on a local PostgreSQL holding a copy of the local data):** unit 261/261, smoke 69, actions 72, security 110, tsc, ESLint and production build pass; no known vulnerabilities in production packages; every table has row level security. Headless Chrome on the local version: customizing at 320, 390 and 1366 px (add, swap, move, remove, rest day, save, reload, back to automatic), and holding to delete with mouse, touch and keyboard on a throwaway account, without errors. **Live site after the deploy:** landing, login and sign-up load, signed-out visitors are sent to the login page from the Workout pages, and Supabase matches the schema with row level security on every table. Not checked: signed-in pages on the live site, a real phone, Safari, Firefox, a screen reader with the hold button.

**Session 18 (release version, on a local PostgreSQL holding a copy of the local data):** unit 243/243, smoke 67, actions 61, security 109, tsc, ESLint and production build pass; no known vulnerabilities in production packages. Headless Chrome on that build: both figures and adding water at 390 and 1366 px, without errors. Before the release, on the local version: 0% to 360% of the goal, goals of 500 ml, 2 L and 6 L, adding, deleting, changing the date and reloading, reduced motion, and 320 to 1920 px without sideways scrolling. **Live site after the deploy:** landing, login and sign-up load, signed-out visitors are sent to the login page, and no errors were logged. Not checked: the live Water page signed in, a real phone, Safari, Firefox.

**Session 17 (release version, on a local PostgreSQL holding a copy of the local data):** unit 243/243, smoke 67, security 109, actions 60 of 61 (the rest-day check above), tsc, ESLint and production build pass; no known vulnerabilities in production packages. Headless Chrome: sign-up and code page at 390 and 1440 px. On the user's computer: a real code was received and an account created with it. **Live site after the deploy:** landing, login and sign-up load, signed-out visitors are sent to the login page, and a sign-up sent its code through Gmail and refused a wrong one. Not checked: creating an account on the live site with a real code, and the first scheduled run of the keep-alive job.

**Session 16, food photos and profile banner (release version, on a local PostgreSQL holding a copy of the local data):** unit 176/176, smoke 57, actions 60, security 95, tsc, ESLint and production build pass. Headless Chrome: Home, Log food and a food page at 390 and 1366 px, Settings at 390, 820, 1366 and 1920 px, no broken photos or sideways scrolling. **Live site after the deploy:** all 428 food photos and the 3 banner pictures load, every one of the 12,794 foods in the live database has a photo, a wrong password is refused (so the app reaches Supabase), signed-out visitors are sent to the login page, and Supabase needs no migration. Not checked: signed-in pages on the live site, a real phone, Safari, Firefox.

**Session 16 (release version, on a local PostgreSQL holding a copy of the local data):** unit 164/164, smoke 57, actions 60, security 95, tsc, ESLint and production build pass. Headless Chrome on that build: photo picking, a broken file, zoom, pinch, moving and saving, and the navigation jump at 390, 1100 and 1366 px. Before the release, on the local version: home, workout, body, weight and settings at laptop sizes without sideways scrolling. **Live site after the deploy:** landing, login and sign-up load with the new code, signed-out visitors are sent to the login page, and the database has every migration the code expects. Not checked: signed-in pages on the live site, a real AI question or food photo in the restyled chat, a real phone, Safari, Firefox.

**Session 15 (release version, on a local PostgreSQL holding a copy of the local data):** unit 157/157, smoke 57, actions 60, security 95, tsc, ESLint and production build pass. Headless Chrome: every page from 320 to 1920 px without sideways scrolling, the side menu at 5 sizes, 274 random tab taps, and the main features at 5 sizes. **Live site after the deploy:** landing, login and sign-up load with the new design, a wrong password is refused (so the app reaches Supabase), signed-out visitors are sent to the login page. Not checked: signed-in pages on the live site, a real phone, Safari, Firefox.

**Session 14, realistic characters (release version, on a local PostgreSQL):** unit 157/157, smoke 58, actions 61, security 92, tsc, ESLint and production build pass. Headless Chrome: 19 feature checks at phone size, and the viewer, athlete switch and fallback at desktop size. Live site at phone size, with one temporary account deleted afterwards: both model files load, the viewer runs smoothly, an exercise is saved and kept after a reload, and the fallback works. No live errors were logged. Not checked: a real phone, Safari or Firefox.

**Session 14, stuck-save fix (release version, on a local PostgreSQL):** unit 156/156, smoke 58, actions 61, security 92, tsc, ESLint and production build pass. Headless Chrome at phone size: water, goals, workout plan, 3D viewer, marking and undoing an exercise, start/pause/resume, food search and the admin exercise list all pass. The local version was also checked on 29 pages at phone and desktop size: no errors, broken images or sideways scrolling. Live site, with one temporary account deleted afterwards: an exercise marked done after 12 s shows its tick in about 0.7 s, and no errors were logged. Not checked: a real phone, Safari or Firefox, Gemini replies.

**Session 13 (merged version, on a local PostgreSQL):** unit 155/155, smoke and actions all pass, security 92/92, tsc, ESLint and production build pass. Live site, with one temporary account deleted afterwards: sign-up, plan, 3D viewer, athlete switch, saving an exercise, and the admin page refusing a normal user all work. Headless Chrome at phone and desktop sizes: viewer, guided workout with timers, and the admin page work without console errors. Not checked: the live admin page signed in as admin, a real phone, the 2D fallback, a `.glb` character inside the running app.

**Session 12 (live site):**

| Check | Result |
|---|---|
| Data copy | ✅ 67,350 records in 23 tables, every value identical; 29 foreign keys, 0 orphaned rows |
| Sign-up, sign-in, sign-out, account deletion | ✅ old sessions stop working |
| Food, water, profile photo, workout plan | ✅ saved and read back |
| Two users against each other's data | ✅ food and water can't be changed in either direction; photo, export and workout stay private |
| Limits | ✅ 5 of 8 parallel wrong passwords tried, then locked; a faked address doesn't help |
| Gemini assistant | ✅ real reply |
| Headless Edge | ✅ 20 pages without errors |
| Data afterwards | ✅ unchanged, except `updatedAt` on the 41 exercises, which the app rewrites when a server starts |
| Not done | ⚠️ signing in with the existing real accounts (passwords not known to the tester); live site on a real phone |

**Session 11 (security):** unit 146/146, security 92/92, smoke 55/55, actions 59/60 ("history lists the day" fails the same way on the original commit, probably on rest days), tsc, ESLint and build pass, and headless Edge shows no CSP errors in production or dev.

**Session 10, end (3D figures, date picker, push):**

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npm run lint` | ✅ clean |
| `npx vitest run` | ✅ 121/121 (9 files; new since the table below: Gemini quota messages, 3 renderer tests, 2 3D-lift tests) |
| `next build` (into `.next-verify`) | ✅ `/workout` 11.1 kB page, 150 kB first load (three.js lazy) |
| Headless Chrome, 3D | ✅ all 41 exercises × 3 moments × both athletes rendered (SwiftShader WebGL) and reviewed; real `/workout` page: 10 thumbnails and 4 step stills are 3D, tutorial plays, drag shows "Reset view", no console errors |
| Headless Chrome, date picker | ✅ 390 / 1280 px, 7 dotted days, 9 disabled future days, click and keyboard navigation, Escape |
| Data check afterwards | ✅ 0 throwaway users left |
| Not done | ⚠️ `npm run smoke` / `npm run test:actions` not re-run after the 3D figures and the date picker; 3D not tried on a real phone GPU |

**Session 10 (workout module):**

| Check | Result |
|---|---|
| `npx tsc --noEmit` | ✅ clean |
| `npm run lint` (and `npx eslint src scripts`) | ✅ clean |
| `npx vitest run` | ✅ 106/106 (9 files; `workout.test.ts` 22 tests: library integrity, poses above the floor, IK, two contrasting profiles, rest days, beginner caps, every limitation, equipment, low-impact triggers, time budget, determinism and variety, fingerprint, progression, streaks, summaries) |
| `npm run build` | ✅ `/workout` 24 kB, `/workout/history`, `/workout/profile`; no `/radar` route |
| `npm run smoke` (production server) | ✅ all checks pass |
| `npm run test:actions` (production server) | ✅ 59/59, including the workout flow, refresh persistence, history and cross-user isolation |
| Headless Chrome screenshots | ✅ `/workout`, `/workout/history`, `/workout/profile`, dashboard at 390 × 844 and 1280 × 900; no horizontal overflow |
| Data check afterwards | ✅ 0 test users left; 48 old meal-suggestion rows still present; 41 exercises synced |
| Not done | ⚠️ no test on a real phone; the player's timers and wake lock were only exercised through the actions, not clicked through in a browser |

**Session 9:**

| Check | Result |
|---|---|
| `npx tsc --noEmit` | ✅ clean |
| `npx eslint src` | ✅ clean |
| `npx vitest run` | ✅ 108/108 (8 files; new: `src/components/AssistantChat.test.tsx`, 7 dropdown tests) |
| Headless Chrome hit test of the dropdown layering | ✅ tap lands on the menu item after the fix (on the chat before) |
| Live Gemini (scripts, real key) | ✅ photo analysis (food + non-food), Ask AI splitting + catalogue matching |
| Food photo audit | ⏳ in progress (98/140 decided, 76 verified); every accepted photo so far was looked at by hand |
| Not done | ⚠️ production build, `npm run test:actions`, `npm run smoke`; no browser click-through of photo logging, Ask AI or the new cards; nothing tested on a real phone |

**Session 8:**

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
- Imported USDA foods: allergens unknown, US names and portions (plus 100 g), diet inferred from the name ("unknown" when unsure).
- `npm run db:seed` wipes the DB **including the imported catalogue**; run `npm run import:usda -- .usda-data` and `npm run import:catalogue` afterwards. The USDA downloads (about 71 MB) sit in the git-ignored `.usda-data/` folder and can be deleted after import.
- `prisma/seed.ts` still writes `budgetPerMealInr`/`costInr` values; they are unused.
- Reminders only fire while the app tab is open. There is no offline data cache.
- Photo-assisted logging (session 9) is AI estimation, not measurement: values can be well off (oil, ghee, coconut, portion size). Photo entries have no catalogue link, so their portion can't be edited, only deleted; iron and calcium are not estimated (unknown).
- Assistant: needs internet, a `GEMINI_API_KEY` and the user's AI consent. The conversation is kept only in the browser tab (closing it clears the chat; there is no saved history). Its rate limit is stored in the database. Google retires models over time: when replies start failing with "model isn't available", set `GEMINI_MODEL` in `.env`. AI answers can be wrong; the app says so on the page.
- The GitHub token used for the first push was pasted into a chat. Revoke it at https://github.com/settings/tokens and use a new one; Git will ask for it once on the next push.
- The general per-user request limits in the middleware are in memory, so each server instance counts on its own. Sign-in, sign-up, assistant, parse and export limits are shared through the database.
- Live site: anyone can sign up, and all users share one Gemini quota.
- **Rare page-load error (open):** React #418 (hydration) now and then on a first load, sometimes followed by `$RS … parentNode` errors; React redraws the page and it works. In a comparison on 28 Dec: 2 of about 240 loads with the session 15 code, 0 of about 240 with the code before it, although it was also seen once in the older code. Pausing the page at every script while it loads did not reproduce it. Session 18: it shows more often when the computer is busy (tsc, ESLint and vitest running beside the browser), also on `/settings/water`, which that session did not change.
- **Photo licences (open):** `public/brand/hero-gym.webp` (from iStock) and `login-gym.jpg` are stock photos without a recorded licence. Buy or replace them. The login photo is only 541×360 and looks soft on large screens.
- Some text is under 4.5:1 contrast: white on the light-blue water buttons, the orange "kcal over" text and white on the chilli buttons.
- Backups of the live database are not set up yet; check what the Supabase plan includes.
- The database connection is encrypted, but the server's certificate isn't verified yet.
- Food photos: chosen by rules from the name, so an unusual user-added food can get a wrong or no photo. Similar foods share one, and some dishes borrow a close one (session 16).
- No "Robusta banana" food exists in the catalogue (only Nendran and USDA "Bananas, raw").
- Using the app on a phone: the PC must stay on; Windows marks the current Wi-Fi as Public (may block the phone); in production mode (`npm start`) the `secure` session cookie breaks login over plain http on the LAN until a setting is added.
- The new component test mocks the server actions; it does not exercise Gemini.
- `DESIGN.md` describes the current design; keep it in step with `globals.css`.
- Workouts (session 10):
  - The plans are general fitness guidance from rules, not a coach or medical advice; the page says so and shows cautions for limitations.
  - Calories are estimates (MET × body weight × time; 70 kg assumed when no weight is known).
  - The demo athletes are rigged characters (session 14) without a working-muscle glow; if a file can't load, the simpler athletes made in code are shown. Older or low-end phones without WebGL get the 2D figure.
  - Progress is saved per set and per exercise; a rest timer or countdown that is running when the page closes is not saved (the exercise resumes from its last saved set).
  - The plan lock is in memory (one process); between server instances, one-workout-per-day uniqueness and a retry prevent duplicate plans.
  - There are no custom exercises or hand-editing of plans yet.
  - The old `MealSuggestion` / `UserFeedback` tables are kept unused; drop them in a later migration only if the user agrees.
- Smart Swap and the `/radar` page were removed in session 10. SRS FR items about meal suggestions are now a documented deviation (the Assistant can still give food ideas when AI is on).
- Email features (verification, forgot password) are not in the app. Without email, a forgotten password can only be reset by someone with access to the database.
- Personal targets are estimates from equations, not medical advice; the app points under-18s and people with special needs to a professional.
- The unslop audit ran without its canon server. To get a canon-verified audit, connect it first: `claude mcp add --transport http unslop https://oleg.design/unslop/mcp`.
- The `three` package adds two lazy-loaded chunks of about 575 kB (about 140 kB gzipped) to pages with exercise figures; they load after the page, not in its first load.
- Git on Windows shows "LF will be replaced by CRLF" warnings; they are harmless (files are stored with LF).

## 8. How to resume

The current code needs PostgreSQL: set `DATABASE_URL` and `DIRECT_URL` in `.env` to a **local** database (see `.env.example`). The user's own folder is on branch `workout-3d-upgrade`: the same workout features and fixes, but still on SQLite. Don't pull `main` there before a local PostgreSQL is ready.

To update the live site, deploy from a clean copy of `main` linked to the Vercel project: `npx vercel deploy --prod`.

```bash
cd "D:\project folder sem6\nutritrack"
npm run dev            # http://localhost:3000
npm test               # unit + component tests
npm run photos:audit   # per-food photos (resumes; --audit-existing re-checks accepted ones)
npm run db:seed        # reset demo data (WIPES the local DB, imported catalogue and all real accounts; ask first)
git add -A; git commit -m "..."; git push   # publish to GitHub (main)
```

Assistant: put `GEMINI_API_KEY=...` in `.env` (key from https://aistudio.google.com/apikey), then turn on AI consent in Settings → Privacy & data or on `/assistant`. Optional `GEMINI_MODEL=<name>` to change the model.

Sign-up emails: put `GMAIL_USER` and `GMAIL_APP_PASSWORD` in `.env` (a Google app password from https://myaccount.google.com/apppasswords, never the normal password), then run `npm run mail:check`.

Schema changes: back up the database, write the migration SQL by hand in `prisma/migrations/<timestamp>_<name>/`, test it on a local PostgreSQL, then run `npm run db:deploy` with `DATABASE_URL` and `DIRECT_URL` set to the target. Never run `prisma migrate dev` or `migrate reset` on production (they can wipe data).

Registered accounts (16 Dec 2026): the two seeded ones below plus two personal Gmail accounts (addresses omitted from the public repository).

Logins:
- Demo user: `demo@nutritrack.local` / `demo1234`
- Admin: `admin@nutritrack.local` / `admin1234`

These are the passwords a fresh local seed creates. They don't work on the live site: published logins are refused there, and the real admin password was changed.

To verify a production build while `npm run dev` is running (PowerShell):

```powershell
$env:NEXT_DIST_DIR = ".next-verify"; npx next build; npx next start -p 3100
# in another terminal:
$env:SMOKE_BASE_URL = "http://localhost:3100"; $env:NEXT_DIST_DIR = ".next-verify"
npm run smoke; npm run test:actions
```

`test:actions` and the security test sign up new users, so they need the fake mail server: start the app with `SMTP_HOST=localhost`, `SMTP_PORT=3200`, `GMAIL_USER=test@test.local` and `GMAIL_APP_PASSWORD=test`, and give the test the same `SMTP_PORT`.

See `README.md` for feature status and `docs/TEST_CHECKLIST.md` for the acceptance checklist and demo script.
