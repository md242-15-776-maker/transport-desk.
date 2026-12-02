---
name: check-security
description: Full security check of Transport Desk. Runs the attack tests, then acts as a hacker to find and fix new holes, repeating until nothing breaks. Use when the user says "check security", "security check", "hack the site" or "audit".
---

# Check security (Transport Desk)

Act as the world's best attacker against THIS project (the user owns it and authorised this). Loop: attack, fix, re-attack, until every attack fails. Keep students' experience simple: never add a password, captcha or extra step for students, and keep rate limits generous (campus shares a few IPs).

## 1. Baseline
- `npm test` (attack suite in `tests/security.test.js`), `npm audit`.
- Read `CLAUDE.md` and `docs/ARCHITECTURE.md`, then check the security rules and verify each one still holds in the code:
  server trusts only the signed token; every write route is staff-only or deliberately public + rate limited + validated; `esc()`/`safeHref()` for all dynamic HTML; no inline scripts/handlers; no secrets in code or git; generic errors; no wildcard CORS; exact `require()` file-name case.
- `git grep -n -E "mongodb(\+srv)?://[^$ ]*:[^$ ]*@|SECRET|password *=|api[_-]?key"` and check `.gitignore` covers `.env`. Check `git log -S` for secrets in history and tell the user to rotate anything found.

## 2. Hack it (write each new attack as a test in `tests/security.test.js`, watch it fail, fix, watch it pass)
Try at least these, plus anything new you think of:
- Auth: forged/tampered/expired tokens, role from body or localStorage, NoSQL operators (`{"$ne":null}`) in every field, parallel/race guesses vs lockout, privilege escalation between roles, self-edit, revoked sessions (logout, password change, removal).
- Input: stored XSS payloads and `javascript:`/`data:` URLs in every saved field, prototype pollution (`__proto__`), mass assignment, oversized/deeply nested/malformed JSON, wrong Content-Type, Unicode/NUL bytes, parallel duplicate creates (must not 500).
- Split servers: public mode must 404 every staff route (even with a valid staff token) and refuse staff sign-in; admin mode must refuse students; check `PUBLIC_ALLOW` in src/middleware/publicGate.js did not gain a write/staff route; test `ADMIN_ALLOWED_IPS`.
- Admin site (`admin/`) and student site (`public/`): esc()/safeHref() on everything, no inline script/handlers, modules in `shared/` too; executives must not reach Team features; unsaved-changes and save flows must not 500.
- Exposure: static paths and traversal (`/.env`, `/server.js`, `/.git/config`, encoded `..`), error leakage, password hashes in responses, headers (CSP no `unsafe-inline` scripts, nosniff, frame-ancestors), CORS from a foreign Origin, HTTPS redirect and Host-header injection in production mode.
- Abuse: flooding public endpoints (login, routine, complaints, demand), spam data, rate-limit bypass via `X-Forwarded-For`.
- Front-end: open the page (Playwright/Edge if available), post XSS through the UI as staff, check the console for CSP errors, test light/dark and a 390px mobile width.

## 3. Fix rules
- Fix the root cause, not the symptom. Do not break features. Keep it simple for students.
- After every fix re-run `npm test`. Repeat section 2 with new ideas until a full pass finds nothing.

## 4. Report (short, plain language)
List: what you attacked, what broke (and the fix), what held, and remaining risks the user must decide on (e.g. students have no password; superadmin can be locked out 15 min). Never commit or push unless asked. Remind about rotating any leaked secret.
