# Test & acceptance checklist (SRS §13)

Legend: **U** = unit test (`npm test`) · **S** = smoke test (`npm run smoke`) · **A** = server-action test (`npm run test:actions`) · **M** = manual check in a browser

| # | SRS criterion | How verified | Status |
|---|---|---|---|
| 1 | Food search returns relevant entries and regional aliases | S (chaya → tea, meen → fish curry, kappa → tapioca, noolappam → idiyappam, sushi, multi-word "chicken curry", browse by cuisine/group with paging, source tags), U (tokenising, ranking) | ✅ |
| 2 | Serving-unit conversion and nutrient aggregation give expected results | U (scale, aggregate, multi-item meal totals, recipe), A (2 × "2 idlis" = 160 g = 211.2 kcal; 3-item breakfast tray total) | ✅ |
| 3 | Meal create / edit / delete / repeat updates dashboard totals | A (several foods in one meal, duplicate submit → one row, edit, delete one item keeps the rest, empty-slot cleanup, dashboard day total), M (repeat yesterday) | ✅ (repeat: manual) |
| 4 | Missing nutrient values stay unknown, not zero | U, S (fish fry calcium = null; imported foods keep unknown fibre as null) | ✅ |
| 5 | Gap Radar explains the reference target, completeness and caveats | U, A ("Possibly below" + "not a diagnosis") | ✅ |
| 6 | Meal suggestions respect preferences and hard exclusions, and use the day's log | U (diet, dislike, allergy, unknown allergen, low protein → protein-rich, energy met → fibre-rich/light, little eaten → balanced, no repeat today), S + A on real data | ✅ |
| 7 | Each explanation matches its ranking factors | U (score = Σ weighted factors over 4 factors; text built from factors) | ✅ |
| 8 | ~~Barcode no-match offers manual fallback~~ Barcode scanning removed (owner decision, Dec 2026); manual food entry replaces it | S (`/scan` and `/api/barcode/*` return 404; Log Food links to manual entry) | ✅ |
| 9 | Water logs and configurable goals update correctly | A (add, validate, delete; goal form validation; water goal editor) | ✅ |
| 10 | Authentication stops users accessing other users' logs | S (private food 404, export isolation, tampered token), A (cannot delete another user's item; another user's client key rejected) | ✅ |
| 11 | Export / delete flows work | S (export), A (cascade delete), M (Delete-logs button) | ✅ |
| 12 | Mobile layouts, loading, empty, error and offline states | Headless screenshots at 320 / 390 / 1366 px (no horizontal overflow), M (toggle DevTools offline) | ✅ layout · ☐ offline manual |
| 13 | Profile & settings editors save and show values | A (personal, food, restrictions, water, change password incl. wrong current password), S (all 7 editors render, unknown section 404) | ✅ |

**MVP acceptance:** a user logs meals with serving sizes, sees a trustworthy summary, views a caveated possible-gap insight and receives ≥ 2 explainable alternatives that respect preferences. Verified end-to-end by `test:actions`.

**Deviation from SRS FR-07:** the per-meal budget preference and its ranking weight were removed at the owner's request (Dec 2026). The weights are now goal 45 %, preference 30 %, practicality 15 %, variety 10 %.

## Manual demo script (Appendix of the SRS)

1. Sign in as `demo@nutritrack.local` / `demo1234`.
2. **Log** → Breakfast → search "puttu", tap **+** to add it; search "kadala" and add it; add *Tea with milk & sugar*. Show the breakfast tray: three items, combined kcal and macros, edit one quantity, delete one item.
3. **Home**: the calorie ring, macro bars and Breakfast card update straight away. Unlogged meals say "Not logged yet", not zero.
4. **Suggestions** → Dinner → *Suggest dinner*: read the "Why" line (based on what was eaten today), the macros and the score breakdown. Open **Show Alternatives**. Reject one with a reason and show the re-ranked list.
5. **Log This Meal** on one option (or **Add to Meal Plan**, then "I ate this" on Home). Add 250 ml of water from Home.
6. **Profile**: open *Restrictions & allergies*, add "milk", save, and show the confirmation; suggestions no longer include dairy dishes.
7. **Analytics**: show the weekly bars (lighter bars are partly logged days) and the insights.
