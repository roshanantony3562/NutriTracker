# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Indian adults who want to keep an eye on everyday eating habits. They mostly eat home-style Indian food, measure portions in household terms (a ladle of sambar, two idlis, a cup of rice) and care about cost. They open the app several times a day, usually on a phone, right after or before a meal. The job: "tell me what I've had and what to eat next, in food I actually eat." Kerala and South Indian dishes are the starting catalogue, not the boundary.

Secondary: an administrator who maintains the food catalogue and resolves reported entries.

The design is judged by real day-to-day users, not a presentation panel.

## Product Purpose
NutriTrack AI turns confirmed food logs into a decision about the next meal. It shows what has been logged and how complete the day's data is, which nutrients may be under-represented so far, and two or more practical, explainable next-meal options, based on what was actually eaten today, that respect diet, dislikes and allergies. Success: a user logs a meal in seconds, understands the day at a glance, and accepts a suggestion they'd really eat.

## Positioning
Nutrition Gap → Smart Swap: a deterministic, explainable ranking engine (goal 45%, preference 30%, practicality 15%, variety 10%; the budget factor was removed in Dec 2026). Every suggestion shows its score breakdown and data source. It is built on a regional catalogue with local names and household servings, and it always separates "unknown" from "zero". Generic calorie counters only report totals.

## Operating Context
- Phone-first web app (PWA), used in short bursts around meals. Desktop is secondary.
- Fully local: Next.js + SQLite/Prisma, with no cloud accounts and no runtime API calls. The catalogue is extended offline from public-domain USDA FoodData Central CSVs.
- Daily loop: Today → Log → Gap Radar & Smart Swap → Water → Week.

## Capabilities and Constraints
- Features: meal logging (several foods per meal, search and browse by 22 cuisines/groups, typed/voice text, manual food entry, repeat yesterday, recipes), dashboard with completeness, Gap Radar, Smart Swap (accept/reject/regenerate, plan), water, weekly insights + Goal Coach, goals, profile overview with separate settings editors (personal, food, restrictions, water, reminders, privacy, security), admin catalogue.
- Catalogue values are approximate estimates (`verified: false`) until checked against IFCT 2017 / USDA.
- Terminology: "Gap Radar", "Smart Swap", "Label Lens", "completeness", "estimate", "possibly below".
- Not a medical device. Never diagnose, prescribe, guarantee allergy safety, shame, or encourage restriction. Goals are suggested, never silently changed.

## Brand Commitments
- Name: NutriTrack AI.
- Voice: calm, plain, honest about uncertainty; supportive, never shaming.
- SRS direction: calm, trustworthy; avoid generic AI dashboards, excessive cards, decorative gradients, clutter and fake charts. Earlier docs mention "restrained natural/green accents"; this is open for the redesign.

## Evidence on Hand
- 57 seeded + 84 curated Indian foods with aliases and servings (`src/data/catalogue.ts`, `src/data/catalogue-extra.ts`), plus ~12,650 imported USDA foods; seeded demo user with 7 days of logs.
- No testimonials, user counts, clinical validation or press. Do not fabricate any.

## Product Principles
1. Honest data first: show completeness and uncertainty; unknown is never zero.
2. Next meal over past totals: every screen should lead toward a practical decision.
3. Familiar food, familiar measures: Indian dishes and household servings come before grams.
4. Explain everything: every score and suggestion carries its reasons and source.
5. Supportive, not judgmental: no streak pressure, no red-alarm framing.

## Accessibility & Inclusion
Readable type, scalable text, screen-reader labels, sufficient contrast (WCAG AA), large touch targets for one-handed phone use. Users may be on budget Android phones and slow networks.
