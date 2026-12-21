---
version: 1
slug: "src-app-app-dashboard-page-tsx"
primary_target: "src/app/(app)/dashboard/page.tsx"
related_targets: ["src/app/globals.css","src/app/(app)/layout.tsx","src/components/AppNav.tsx","src/components/ui.tsx","src/app/page.tsx"]
---

# Surface brief: NutriTrack app shell + all screens (replacement world: Spice market)

- Scope: full visual replacement across every screen; replaces the purple/lavender reference world. Features, flows, data, APIs and factual copy stay.
- Mode: Operate (landing is a light Persuade surface in the same world).
- Audience: Indian adults; laptop and phone used equally, daytime around meals.
- Job: understand the day at a glance and act on the next meal.
- Constraints: PRODUCT.md safety/honesty rules; WCAG AA; no horizontal scroll; fonts via next/font; food photos only licensed (Wikimedia Commons, credited in public/food/CREDITS.md) and stored locally; Analytics (/insights) and Water (/water) page files are not edited, they only inherit shared tokens.
- User steer: vibrant colour, different colour patterns, real food images; must not feel plain or clinical.
- Open decisions: none.

## Direction contract

THESIS: NutriTrack looks like an Indian vegetable and spice market at mid-morning: every food group has its own vivid colour and real food photographs lead. It refuses the single-accent white health app and the violet SaaS look.

OWN-WORLD: Deep aubergine shell (#3a1d3f) for the sidebar, mobile bar and wordmark; light warm-grey ground (#f6f3ee) with white cards; chilli red (#cf3a1f) for the primary action only; turmeric (#f4b41a) for the next-meal highlight. Eight market colours code food groups (chilli, turmeric, leaf, brinjal, sky, coconut-brown, guava pink, curry-leaf teal), drawn as rings around photos and as dots on chips. Macro colours fixed. Flat colour, no gradients; photos never tinted. Bricolage Grotesque display and numbers, Figtree body.

STORY: The visitor is greeted by name, sees today's meals as real food photos ringed in their group colours, reads kcal and macros as big numbers, and acts on the next meal shown as a large photo card; logging, suggestions, water and analytics are one tap away in the aubergine bar.

FIRST VIEWPORT: Desktop: aubergine left sidebar with wordmark and full nav; content grid with greeting and date switcher, a wide next-meal photo card (photo left, dish name and reason right, chilli "Add" button), ring card and macro numbers, today's meals with photo thumbs. Mobile: same order stacked, bottom bar Home / Log / Suggestions / Analytics / Profile.

FORM: Grounded candidate (spice and vegetable market) chosen by the user after two re-rolls; seed:95d179fe01b5d164.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
