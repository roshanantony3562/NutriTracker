# Vital design system: "Spice market"

**Several colours, no purple, no black panels (28 Dec 2026, the user's choice).** Deep teal shell, ocean-blue workout and dinner cards, green coach card, burnt-orange summary, and a colour per page in the navigation (`tone` in `AppNav.tsx`). Black is only for the landing page and the sign-in photos. The glass look on top is in `src/app/glass.css`.

Brand (22 Dec 2026): the **Vital** name ("VITAL" set in Plus Jakarta Sans ExtraBold with wide tracking, plus a small "HEALTH & FITNESS" line) and the user's ribbon mark in navy #101B2D and green #02D272. The mark always sits on a light #F4F7F6 tile so it reads on the teal sidebar (`LogoMark` in `src/components/Wordmark.tsx`, art in `public/brand/vital-mark.png`). 

An Indian vegetable and spice market at mid-morning. Every food group has its own vivid colour, real food photographs lead, and a deep teal shell holds the app together. It replaces the earlier violet-on-lavender look (Dec 2026).

Source of truth for tokens: `src/app/globals.css` (`:root` + `@theme inline`). Food-group colours: `MARKET` / `CATEGORY_ICON` in `src/components/ui.tsx`.

## Colour

| Role | Token | Value | Use |
|---|---|---|---|
| Shell | `--accent-night` / `--board` | `#0d4f52` teal / `#14507f` blue | Sidebar, side menu, coach/highlight cards |
| Ground | `--bg` | `#f8f7f4` | Page background |
| Surface | `--surface` | `#ffffff` | Cards |
| Ink | `--ink` | `#1f1f22` | Body text |
| Muted | `--muted` | `#6e6e74` | Secondary text |
| Lines | `--line` / `--line-strong` | `#ece5e1` / `#d8ccc8` | Dividers, borders |
| Primary action | `--cta` / `--cta-deep` | `#d9472b` / `#b8391f` chilli | `.btn-primary` only, flat (no gradient) |
| Highlight | `--spice` / `--spice-soft` / `--spice-ink` | `#f4b41a` / `#fff3d1` / `#1b1b1e` turmeric | Active nav pill, next-meal header, suggested-meal callouts |
| Interactive | `--accent` / `--accent-deep` / `--accent-soft` | `#0f766e` / `#0b5751` / `#e3f3f0` teal | Selected pills, focus ring, wells |
| Links | `--link` (`text-accent`) | `#0f6a63` teal | Text links and small icons on light |
| On shell text | `--on-accent-muted` | `#d8ebe8` | Inactive nav text on teal |

Food groups (ring around photos, icon tiles, feature wells): chilli `#d9381e`, turmeric `#e09a00`, leaf `#2e9e4f`, olive `#5f7a1f`, sky `#1f86d6`, coconut `#9a5a26`, guava `#e04a63`, curry-leaf teal `#0f8f83`, each with a pale tint.

Macro colours are fixed and unchanged: kcal `#f26a2e`, protein `#2f9e5b`, carbs `#e9a21b`, fat `#3a7bea`, fibre `#14917e`, iron `#8c5646`, calcium `#5f6b85`, water `#3a8ef0`.

Rules: flat colour only, no gradients; photos are never tinted; colour carries meaning (group, macro, state, action), never decoration.

## Type

- **Plus Jakarta Sans** 400–800 for everything (`--font-sans` and `--font-display`); headings `h1`, `h2`, `.font-display` and the wordmark use tracking -0.02em (wordmark -0.03em). Chosen in the Dec 2026 meal-card brief.
- Loaded with `next/font/google` (self-hosted at build). The type scale is unchanged (`--text-*` in globals.css).

## Imagery

- 20 food-group photos in `public/food/cat/<category>.jpg` (500 px) plus `hero.jpg` and `sadya.jpg` (960 px), all from Wikimedia Commons under CC/PD licences. Credits are in `public/food/CREDITS.md`, provenance in `public/food/provenance.json`.
- `FoodThumb` shows a photo of the kind of food (`public/food/kinds/`, 640×480 WebP, CC0 or public domain) with a 2–3 px ring in the group colour; a food that matches no kind falls back to an icon tile.
- Food photos show the type of food, not always the exact dish or cut.
- Settings has a picture banner behind the profile photo (`public/brand/profile-banner*.webp`).

## Components

- Cards: white, 22 px radius, 1 px hairline border, soft neutral shadow (`--shadow-card`); `.tap` adds lift + press feedback to clickable cards. Each purpose-built card has its own composition (Dec 2026): meal cards in `MealCard.tsx` (breakfast sunrise gradient + sun, lunch white with leaves and photos at the bottom, dinner a dark night card with moon and stars, snacks coral dots with a side photo); Calories (large ring + bold Eaten figure + target/remaining tiles); Nutrition breakdown (three macro rings on tinted tiles + fibre/water bars); meal progress (checkpoint per meal); recommendation (photo with gradient overlay, turmeric badge, score ring); Water (card fills like a glass with a drifting wave); Weight (turmeric scale ruler); Day summary (accent edge + round nutrient badges); Log tray (header in the meal's colours, `src/lib/mealTheme.ts`); food detail (name on the photo, floating kcal chip); EmptyState (layered rings illustration). Water page (31 Dec 2026): one full-width card, `src/components/water/`, styles in `hydration.module.css` only. A glass human figure, female or male from the body profile (both stand relaxed, arms close to the body; she has short wavy hair, he has broader shoulders) fills from the feet up with layered waves, bubbles and light; beside it the percentage, amounts, add buttons and 250 ml tumblers that fill one by one. Animations run from saved entries, entries are a droplet timeline. Analytics: every chart card has an icon well, a tinted plot area, a labelled dashed target and the average of fully logged days; breakdown donut shows the week's macro kcal in its centre with tinted share tiles; 'This week' is a turmeric numbered list. Decorative helpers in globals.css: `.deco-dots`, `.deco-ticks`, `.deco-stars`, `.wave-drift` (all motion off under prefers-reduced-motion).
- Buttons: `.btn-primary` flat chilli; `.btn-secondary` white with teal text; `.btn-ghost` teal text.
- Navigation: teal sidebar (desktop) with the active item as a turmeric pill with dark text. Hamburger (`NavMenu.tsx`): below xl it opens a side menu with every page; from xl it shrinks the sidebar to the icon rail (remembered in the `vital-nav` cookie). The phone bottom bar (`TabBar` in `AppNav.tsx`) marks the open tab with one liquid-glass drop in the page colour: on a tap it squashes, leaps to the new tab with a joined tail and settles (about 0.6 s). With reduced motion it simply appears there.
- Logo: mint tile with a green apple (leaf and stem) holding a white disc, an orange progress arc and a green check (`LogoMark`, `public/icon.svg`).
- Menu icons (28 Dec 2026): drawn for Vital in `NavGlyphs.tsx` and `LandingGlyphs.tsx`, solid shapes with one part in the page colour. No stock line icons in the sidebar or side menu.
- Progress ring: flat kcal colour on its tint.

- Dashboard (Dec 2026, from the user's 'Pastel Nutrition Tracker Dashboard' reference): orange gradient Log Food pill at the top, a peach meal-progress card (ring = share of meals logged, On track / pending badge, 4 coloured segments), pastel meal cards (26 px radius, tint-to-white wash, wave at the bottom, 48 px food photos, kcal in the meal colour, illustrated empty plate with a solid 'Log <meal>' button), an encouragement banner with a food photo linking to the next meal in the log, and (session 10) a Today's workout card in the old next-meal slot. Meal colours (MEAL_TONE): breakfast #fff5dc/#c2410c, lunch #e7f6eb/#1f7a3d, dinner #e6f0fa/#1b5a96, snacks #fdebf1/#c4314b (white text on the solid colours is AA). Phone bottom bar: active tab is a #c43d22 pill with icon and label.

## Constraints

- Analytics (`/insights`) and Water (`/water`) page files are not edited; they inherit tokens only.
- WCAG AA: white on teal, dark ink on turmeric and ink on the ground pass. White on the brief's chilli `#d9472b` is about 4.3:1, which passes for large or bold text but is just under AA (4.5:1) for normal body text; use `#c43d22` or darker if strict AA is needed.

## Workout module (session 10)

- Same tokens: blue `--board` hero boards, chilli `--cta` primary actions, turmeric `--spice` for the progress ring and "today" badges, teal `--accent` for secondary data.
- Exercise figures (from the user's character art): filled navy athlete #222A3D (far limbs #141A28), orange #FF6A13 tank top and shorts, neon #C6F31A waistband, wristband and soles. Woman: ponytail with a neon tie; man: short hair, broader build. The user picks one with the "Demo athlete" switch (defaults to the body profile's sex). Working muscles glow #EEFBBF. No photos or videos.
- 3D figures (three.js): the same athlete as shaded 3D shapes on a warm floor disc #F3EFEA with a soft shadow; props are off-white #EFE9E3 blocks, the mat lime #D9EF9C. Working limbs get a neon #C6F31A outline glow (a back-face shell at 38 % opacity), the torso a warm orange glow. Side-view exercises are shown in three-quarter view from the near side, front-view ones from the front. The tutorial can be dragged to turn ("Reset view" brings the default angle back); thumbnails and the step strip are still 3D renders. The 2D figure is the fallback.
- The player is a full-screen teal sheet with large tap targets. The rest timer uses turmeric.
- Charts: single-hue bars (teal; the current week in chilli), no legend for one series, hover/focus tooltips; the calendar uses one sequential turmeric ramp (#fdf0cd → #643b05), and rest and missed days also carry an icon.
