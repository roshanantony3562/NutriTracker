# Vital design system: "Spice market"

Brand (22 Dec 2026): the **Vital** name ("VITAL" set in Plus Jakarta Sans ExtraBold with wide tracking, plus a small "HEALTH & FITNESS" line) and the user's ribbon mark in navy #101B2D and green #02D272. The mark always sits on a light #F4F7F6 tile so it reads on the aubergine sidebar (`LogoMark` in `src/components/Wordmark.tsx`, art in `public/brand/vital-mark.png`). The app palette itself is unchanged.

An Indian vegetable and spice market at mid-morning. Every food group has its own vivid colour, real food photographs lead, and a deep aubergine shell holds the app together. It replaces the earlier violet-on-lavender look (Dec 2026).

Source of truth for tokens: `src/app/globals.css` (`:root` + `@theme inline`). Food-group colours: `MARKET` / `CATEGORY_ICON` in `src/components/ui.tsx`.

## Colour

| Role | Token | Value | Use |
|---|---|---|---|
| Shell | `--accent-night` / `--board` | `#3a1d3f` aubergine | Sidebar, mobile bottom bar, landing band, coach/highlight cards |
| Ground | `--bg` | `#f8f7f4` | Page background |
| Surface | `--surface` | `#ffffff` | Cards |
| Ink | `--ink` | `#292331` | Body text |
| Muted | `--muted` | `#77717d` | Secondary text |
| Lines | `--line` / `--line-strong` | `#ece5e1` / `#d8ccc8` | Dividers, borders |
| Primary action | `--cta` / `--cta-deep` | `#d9472b` / `#b8391f` chilli | `.btn-primary` only, flat (no gradient) |
| Highlight | `--spice` / `--spice-soft` / `--spice-ink` | `#f4b41a` / `#fff3d1` / `#3a1d3f` turmeric | Active nav pill, next-meal header, suggested-meal callouts |
| Interactive | `--accent` / `--accent-deep` / `--accent-soft` | `#7a2f7d` / `#55205a` / `#f5e8f3` brinjal | Links, selected pills, focus ring, wells |
| On shell text | `--on-accent-muted` | `#e8d5e9` | Inactive nav text on aubergine |

Food groups (ring around photos, icon tiles, feature wells): chilli `#d9381e`, turmeric `#e09a00`, leaf `#2e9e4f`, brinjal `#7a2f7d`, sky `#1f86d6`, coconut `#9a5a26`, guava `#e0407a`, curry-leaf teal `#0f8f83`, each with a pale tint.

Macro colours are fixed and unchanged: kcal `#f26a2e`, protein `#2f9e5b`, carbs `#e9a21b`, fat `#3a7bea`, fibre `#14917e`, iron `#a64fc7`, calcium `#5f6b85`, water `#3a8ef0`.

Rules: flat colour only, no gradients; photos are never tinted; colour carries meaning (group, macro, state, action), never decoration.

## Type

- **Plus Jakarta Sans** 400–800 for everything (`--font-sans` and `--font-display`); headings `h1`, `h2`, `.font-display` and the wordmark use tracking -0.02em (wordmark -0.03em). Chosen in the Dec 2026 meal-card brief.
- Loaded with `next/font/google` (self-hosted at build). The type scale is unchanged (`--text-*` in globals.css).

## Imagery

- 20 food-group photos in `public/food/cat/<category>.jpg` (500 px) plus `hero.jpg` and `sadya.jpg` (960 px), all from Wikimedia Commons under CC/PD licences. Credits are in `public/food/CREDITS.md`, provenance in `public/food/provenance.json`.
- `FoodThumb` shows the group photo with a 2–3 px ring in the group colour; products and recipes fall back to icon tiles.
- Photos are illustrative of the food group, not the exact dish.

## Components

- Cards: white, 22 px radius, 1 px hairline border, soft aubergine-tinted shadow (`--shadow-card`); `.tap` adds lift + press feedback to clickable cards. Each purpose-built card has its own composition (Dec 2026): meal cards in `MealCard.tsx` (breakfast sunrise gradient + sun, lunch white with leaves and photos at the bottom, dinner a dark night card with moon and stars, snacks coral dots with a side photo); Calories (large ring + bold Eaten figure + target/remaining tiles); Nutrition breakdown (three macro rings on tinted tiles + fibre/water bars); meal progress (checkpoint per meal); recommendation (photo with gradient overlay, turmeric badge, score ring); Water (card fills like a glass with a drifting wave); Weight (turmeric scale ruler); Day summary (accent edge + round nutrient badges); Log tray (header in the meal's colours, `src/lib/mealTheme.ts`); food detail (name on the photo, floating kcal chip); EmptyState (layered rings illustration). Water page: hero is a filling glass with wave and glass-count chips, Add Water card has a blue header and glass/bottle preset tiles, entries are a droplet timeline. Analytics: every chart card has an icon well, a tinted plot area, a labelled dashed target and the average of fully logged days; breakdown donut shows the week's macro kcal in its centre with tinted share tiles; 'This week' is a turmeric numbered list. Decorative helpers in globals.css: `.deco-dots`, `.deco-ticks`, `.deco-stars`, `.wave-drift` (all motion off under prefers-reduced-motion).
- Buttons: `.btn-primary` flat chilli; `.btn-secondary` white with brinjal text; `.btn-ghost` brinjal text.
- Navigation: aubergine sidebar (desktop) with the active item as a turmeric pill with aubergine text. The phone bottom bar uses the assistant's water theme (`.aqua-bar`): frosted light-blue glass, muted navy items, the active item a navy pill with white text.
- Logo: mint tile with a green apple (leaf and stem) holding a white disc, an orange progress arc and a green check (`LogoMark`, `public/icon.svg`).
- Progress ring: flat kcal colour on its tint.

- Dashboard (Dec 2026, from the user's 'Pastel Nutrition Tracker Dashboard' reference): orange gradient Log Food pill at the top, a peach meal-progress card (ring = share of meals logged, On track / pending badge, 4 coloured segments), pastel meal cards (26 px radius, tint-to-white wash, wave at the bottom, 48 px food photos, kcal in the meal colour, illustrated empty plate with a solid 'Log <meal>' button), an encouragement banner with a food photo linking to the next meal in the log, and (session 10) a Today's workout card in the old next-meal slot. Meal colours (MEAL_TONE): breakfast #fff5dc/#c2410c, lunch #e7f6eb/#1f7a3d, dinner #f0eefd/#5b45c9, snacks #fdebf1/#be2f68 (white text on the solid colours is AA). Phone bottom bar: active tab is a #c43d22 pill with icon and label.

## Constraints

- Analytics (`/insights`) and Water (`/water`) page files are not edited; they inherit tokens only.
- WCAG AA: white on aubergine, aubergine on turmeric and ink on the ground pass. White on the brief's chilli `#d9472b` is about 4.3:1, which passes for large or bold text but is just under AA (4.5:1) for normal body text; use `#c43d22` or darker if strict AA is needed.

## Workout module (session 10)

- Same tokens: aubergine `--accent-night` hero boards, chilli `--cta` primary actions, turmeric `--spice` for the progress ring and "today" badges, brinjal `--accent` for secondary data.
- Exercise figures (from the user's character art): filled navy athlete #222A3D (far limbs #141A28), orange #FF6A13 tank top and shorts, neon #C6F31A waistband, wristband and soles. Woman: ponytail with a neon tie; man: short hair, broader build. The user picks one with the "Demo athlete" switch (defaults to the body profile's sex). Working muscles glow #EEFBBF. No photos or videos.
- 3D figures (three.js): the same athlete as shaded 3D shapes on a warm floor disc #F3EFEA with a soft shadow; props are off-white #EFE9E3 blocks, the mat lime #D9EF9C. Working limbs get a neon #C6F31A outline glow (a back-face shell at 38 % opacity), the torso a warm orange glow. Side-view exercises are shown in three-quarter view from the near side, front-view ones from the front. The tutorial can be dragged to turn ("Reset view" brings the default angle back); thumbnails and the step strip are still 3D renders. The 2D figure is the fallback.
- The player is a full-screen aubergine sheet with large tap targets. The rest timer uses turmeric.
- Charts: single-hue bars (brinjal; the current week in chilli), no legend for one series, hover/focus tooltips; the calendar uses one sequential brinjal ramp (#f3e4f1 → #6b2470), and rest and missed days also carry an icon.
