# NutriTrack design system: "Spice market"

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
- Navigation: aubergine sidebar (desktop) and bottom bar (phone); the active item is a turmeric pill with aubergine text; the focus ring is turmeric on the shell.
- Logo: turmeric tile with an aubergine bowl, white rice and a curry leaf (`LogoMark`, `public/icon.svg`).
- Progress ring: flat kcal colour on its tint.

- Dashboard (Dec 2026, from the user's 'Pastel Nutrition Tracker Dashboard' reference): orange gradient Log Food pill at the top, a peach meal-progress card (ring = share of meals logged, On track / pending badge, 4 coloured segments), pastel meal cards (26 px radius, tint-to-white wash, wave at the bottom, 48 px food photos, kcal in the meal colour, illustrated empty plate with a solid 'Log <meal>' button), an encouragement banner with a food photo linking to suggestions. Meal colours (MEAL_TONE): breakfast #fff5dc/#c2410c, lunch #e7f6eb/#1f7a3d, dinner #f0eefd/#5b45c9, snacks #fdebf1/#be2f68 (white text on the solid colours is AA). Phone bottom bar: active tab is a #c43d22 pill with icon and label.

## Constraints

- Analytics (`/insights`) and Water (`/water`) page files are not edited; they inherit tokens only.
- WCAG AA: white on aubergine, aubergine on turmeric and ink on the ground pass. White on the brief's chilli `#d9472b` is about 4.3:1, which passes for large or bold text but is just under AA (4.5:1) for normal body text; use `#c43d22` or darker if strict AA is needed.
