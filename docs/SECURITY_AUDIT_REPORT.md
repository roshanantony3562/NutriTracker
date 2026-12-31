# Security audit report

**App:** Vital (formerly NutriTrack AI) · **Date:** 23 December 2026 · **Base commit:** `522c91e`
**Scope:** all pages, 5 API routes, 11 server-action files, middleware, Prisma schema and queries, configuration, dependencies, the full Git history and the public GitHub settings.

## Summary

- **Access control was already sound.** Before any change, no test let user A read or change user B's data, and no test let a normal user run an admin action.
- **The serious problems were around it:** a published admin password that works, sign-in limits that could be bypassed, and no browser-side protection (CSP and other headers).
- An attack script (`scripts/security-test.ts`) was run against the original code and again after the fixes: **25 failed checks before, 0 of 92 after**.
- **No secret was ever committed to Git.** The published demo passwords and one GitHub token still need action from the owner (below).

## Do these yourself

1. **Change the admin password.** The GitHub repository is public and prints `admin@nutritrack.local` with its password, and on 23 Dec 2026 that login still worked on the local database. Sign in under `npm run dev`, then use Profile → Account security. Removing it from the docs would not help, because it stays in Git history.
2. **Revoke the old GitHub token** at https://github.com/settings/tokens. `WORK_HISTORY.md` records that it was once pasted into a chat. It isn't in the repository.
3. **Turn on GitHub protections** (Settings → Code security): secret scanning with push protection, and Dependabot alerts. `main` has no branch protection.

`AUTH_SECRET` and `GEMINI_API_KEY` show no sign of exposure, so they don't need rotating.

## Findings and fixes

"Proven" means the attack worked against the original code.

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | **Critical** | Published admin and demo passwords worked in production, and the sign-in page printed them. *Proven.* | Production refuses those exact logins and hides the hint unless `DEMO_LOGINS=true`. Development is unchanged. The seed script refuses to run in production and accepts `SEED_ADMIN_PASSWORD`. |
| 2 | **High** | Sign-in limit bypass by parallel requests: the counter rose only after the slow password check, so 40 of 40 simultaneous guesses were tried. *Proven.* | Attempts are counted before the check. 5 at most get through. Change-password is fixed the same way. |
| 3 | **High** | Sign-in limit bypass by header: a made-up `X-Forwarded-For` gave a fresh limit each time (130 of 130 tried). *Proven.* | The header is ignored unless `TRUSTED_PROXY_HOPS` is set, and is then read from the right (`src/lib/clientIp.ts`). |
| 4 | **High** | No sign-up limit (60 of 60 accounts created) and no API limit. `/api/parse` scores the whole catalogue on every call. *Proven.* | Sign-ups are limited per hour. Each user has per-minute limits, enforced in the middleware with `429` and `Retry-After`. |
| 5 | Medium | Open redirect after sign-in through `/\host`, `/<tab>/host` and `/.//host`. *Proven.* | `safeNextPath()` in `src/lib/redirect.ts`. |
| 6 | Medium | Signing out only deleted the browser's cookie. A copied cookie worked for up to 7 days. *Proven.* | Signing out raises `sessionVersion`, so every copy stops working. |
| 7 | Medium | No CSP, clickjacking, MIME-sniffing, referrer or HSTS headers. *Proven.* | Nonce-based CSP in the middleware (no inline or eval scripts in production); other headers in `next.config.ts`. |
| 8 | Medium | 6 vulnerable dependency entries (5 high), through `postcss`, `effect` and `deepmerge-ts`. | Next.js 15.5.31 plus npm `overrides`. `npm audit` reports 0. |
| 9 | Medium | `/api/parse` accepted a body of any size. *Proven.* | 8 KB limit, enforced while reading (`413`). Anonymous requests that declare more than 64 KB are refused. |
| 10 | Low | Objects sent as ids became database filters: `{"not":"x"}` deleted all of the caller's **own** rows. Other users were not affected. *Proven.* | `isId()` checks on every action that takes a bare id. |
| 11 | Low | CSRF relied only on the SameSite cookie and Next.js' Origin check. | The middleware also refuses cross-site writes (`Origin` and `Sec-Fetch-Site`). |
| 12 | Low | Food API responses had no `no-store`; on a shared browser a cached profile photo could be reused for another account. *Headers proven.* | `private, no-store` on JSON, `Vary: Cookie` on photos. |
| 13 | Low | Meal logging returned raw error text, which for a database error can include file paths. | Only messages written for users are shown. |
| 14 | Low | Profile photos trusted the browser's file type, so an SVG could reach the image decoder. | The type is checked from the file's bytes. |
| 15 | Low | `/hero-demo` ran a third-party CDN script without an integrity check. | Subresource Integrity hash added. |
| 16 | Low | Repeating meals from day to day could multiply rows without limit; reminders were unlimited. | 100 items per meal, 50 reminders. |
| 17 | Low | bcrypt cost 10; weak passwords accepted; passwords over 72 bytes silently cut; unknown emails answered faster. | Cost 12 (old hashes upgrade at next sign-in), common-password check, 72-byte limit, similar timing for unknown emails. |
| 18 | Low | The middleware skipped `/food/<id>` pages (the pages still checked the session themselves). `/recipes/new` relied on its layout. | Matcher narrowed to image files; the page checks the session itself. |

### Checked and found sound

- **SQL injection:** all queries go through Prisma. The one raw query is a constant.
- **XSS:** no `dangerouslySetInnerHTML`, `eval` or similar in `src`. HTML in a profile name is escaped.
- **SSRF:** no server code fetches a user-supplied address. The image optimiser is now limited to `/food` and `/brand`.
- **Mass assignment:** Zod drops unknown fields; `role`, `userId`, `passwordHash` and `email` sent by the client had no effect.
- **Roles:** `requireAdmin()` reads the role from the database, so a stale admin claim in a token gives nothing.
- **Secrets:** patterns for common keys and the real `.env` values were searched for in all commits, `src`, `public` and the browser bundles: none found. `.env` and the databases were never committed.
- **GitHub Actions:** the repository has no workflows, so there was nothing to review.

## Test results

Run on a production build with throw-away secrets and copies of the database. The real database was not used.

| Check | Result |
|---|---|
| `npm run test:security` | 92/92 (original code: 67 passed, 25 failed) |
| `npm test` | 146/146 (25 new in `src/lib/security.test.ts`) |
| `npm run smoke` | 55/55 |
| `npm run test:actions` | 59/60. "history lists the day" fails **identically on the original commit** |
| TypeScript, ESLint, `next build` | Pass. The build prints a warning about `jose` using `CompressionStream` in the Edge runtime |
| `npm audit` | 0 vulnerabilities (was 6) |
| Headless Edge, production and `npm run dev` | 21 different pages, no CSP or script errors; 3D figures, search, sign-out and sign-in work |
| Photo upload | JPG and PNG accepted, SVG disguised as PNG refused |

| Requested test | Outcome |
|---|---|
| Unauthenticated access to protected APIs | Refused (401); actions without a session change nothing |
| Normal user using admin functions | Refused |
| User A accessing user B's data | Refused for food logs, water, weight, reminders, private foods, photo and export |
| Unauthorised profile and database changes | Ignored |
| User changing their own role | Ignored, at sign-up and in every profile form |
| Invalid or expired tokens | Refused: tampered, `alg=none`, expired, wrong secret, no expiry, old version, deleted user, garbage |
| API abuse | Limited |
| Private keys in frontend code | None found |

`test:actions` "history lists the day": the history page shows an empty state until there is a workout day, so the test probably fails when today is a rest day in the generated plan. The test was left unchanged.

## Behaviour changes

- Signing out now signs the person out on **all** their devices.
- Demo logins don't work under `npm run start` unless `.env` has `DEMO_LOGINS="true"`.
- New passwords can't be very common ones, or longer than 72 bytes.

## Remaining risks

- **Shared sign-in limit.** Without a proxy setting, all visitors share 100 failed sign-ins per 15 minutes, so an attacker could block sign-in for a while. Behind a proxy, set `TRUSTED_PROXY_HOPS` to get per-visitor limits.
- **Account lockout.** Anyone who knows an email can lock its sign-in for 15 minutes.
- **Limits live in memory.** They reset on restart and cover one process. Use Redis or the database before running several.
- **Development mode on a network.** `npm run dev` accepts connections from the local network and allows the published logins. Changing the admin password (above) closes the worst of this.
- **Sign-up reveals whether an email is registered**, and emails aren't verified. Fixing either needs email sending, which was removed on purpose.
- **Data isn't encrypted at rest.** Protect `prisma/dev.db` and its `.bak` copies with disk encryption (BitLocker).
- **Styles allow `'unsafe-inline'`**, because React's `style` props need it. Scripts don't.
- **Assistant quota messages** show every user the Gemini model name and limits. This was an intentional earlier choice.
- **No two-factor sign-in**, and account deletion asks for a 3-second press and hold (the word DELETE until 31 Dec 2026) rather than the password.
- **Overrides:** the `effect` and `deepmerge-ts` versions are newer than Prisma 6 asks for. Remove the overrides when Prisma ships its own update.
- This was a code review with automated attacks, not an independent penetration test.

## Running the security test again

```bash
npm run build && npm run start   # terminal 1
npm run test:security            # terminal 2; restart the server afterwards (it uses up the limits)
```

It adds throw-away users to the database in `.env` and deletes them when it ends.
