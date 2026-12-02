# Transport Desk: instructions for Claude

Campus bus tool for Daffodil (DIU) students. Node + Express 5 + MongoDB (Mongoose). Deployed on Render (Linux, case-sensitive).
Read `README.md` (overview) and `docs/ARCHITECTURE.md` (layers, API, how to add a feature) before changing structure.

## Golden rule: keep it simple for students
Students must never need a password, email, captcha or extra step. Only committee staff (executive / admin / superadmin) log in with a password. Executives share ONE committee password (plus their own ID); only an admin or the superadmin can change it. Admins and the superadmin (ID 096) each have a personal password (the superadmin sets an admin's), because a shared password would let any executive sign in as an admin or the superadmin.
Rate limits are per IP and the whole campus shares a few IPs, so keep them generous (failed logins only count).

## Shortcut: "check security"
When the user says "check security" (or "security check", "hack the site", "audit"), run the `check-security` skill in `.claude/skills/check-security/SKILL.md`: attack, fix, re-attack until nothing breaks, then report.

## Two websites, one API
- `npm start` = **student site** (public mode). Reads, routine/complaint submit, student login only. Every staff endpoint answers 404 there; staff cannot sign in there.
- `npm run admin` = **committee site** (admin mode, own port/service/URL, optional `ADMIN_ALLOWED_IPS`). Staff sign in with ID + password; students are refused.
- Local `npm start` runs `full` mode (both; committee site at `/admin/`). `full` is refused in production.
- The student-site allowlist is `PUBLIC_ALLOW` in `src/middleware/publicGate.js`. A NEW endpoint is hidden from the public site until added there. Never add a staff or write route to it.
- Both servers share the same MongoDB, `SESSION_SECRET`, `SUPERADMIN_PASSWORD` and `COMMITTEE_PASSWORD` (first Executive password; afterwards it is changed in the console and only its hash is stored).

## Layout (details in docs/ARCHITECTURE.md)
- `src/routes` thin HTTP -> `src/services` ALL business logic (throws `AppError`) -> `src/models`. Helpers in `src/lib`, cross-cutting in `src/middleware`, env + constants in `src/config`.
- `src/config/index.js` is the ONLY place that reads `process.env`. Domain constants live in `src/config/constants.js`; never repeat them.
- Front-end: `public/` (students), `admin/` (committee), `shared/` (modules both import). ES modules, no build step. One file per feature; `main.js` only wires.
- State lives in stores (`shared/store.js`); the DOM is a function of the store. Editors use `admin/js/editor.js`.
- `tests/unit.test.js` (pure logic) and `tests/security.test.js` (attacks). Run `npm test` after EVERY change. The flood test in security.test.js must stay the LAST test (it exhausts the login limiter).

## Security rules (do not break)
1. **Never trust the client.** Identity and role come only from the signed token (`requireStaff`, `requireRole`). Never read a role or actor ID from the request body or localStorage.
2. **Every write route is staff-only** unless deliberately public (routine submit, complaint submit): then it is rate limited and validated.
3. **Validate everything** with `src/lib/validate.js`; rebuild saved documents from a whitelist in `src/lib/sanitizers.js`. Reject non-strings (blocks `{"$ne":null}`). Never `$set` req.body.
4. **No XSS:** every dynamic value in `innerHTML` goes through `esc()`, every URL through `safeHref()` (`shared/dom.js`). No inline `<script>`, no `onclick=`, no `javascript:`. CSP is `script-src 'self'`; use `data-action` + `delegateClicks`.
5. **Secrets only in environment variables** (see `.env.example`). Never hardcode them or commit `.env`.
6. **Errors:** services throw `AppError` (safe message); everything else becomes a generic 500 in `middleware/errorHandler.js`. Never send `err.message`, stacks or password hashes to a client.
7. **No wildcard CORS.** Same-origin unless `ALLOWED_ORIGINS` is set.
8. Respect exact file-name case in `require()`. Render is Linux.
9. Before adding a dependency run `npm audit`. Keep it at 0 vulnerabilities.

## Roles
`superadmin` (ID 096, password from `SUPERADMIN_PASSWORD`) > `admin` > `executive` > `student`.
The superadmin and admins appoint admins and executives, set an admin's password and give titles (never to themselves, never to the superadmin). Only the superadmin demotes or removes an admin (so admins cannot lock each other out). Admins also remove executives. The superadmin is permanent: nobody removes or edits it (it edits its own profile). An admin can leave on their own but is removed only by the superadmin; an executive can leave on their own. Everyone edits their own profile (name, optional WhatsApp/Instagram/Facebook); titles are set by the superadmin (anyone) or an admin (executives). The Superadmin is the site owner, not a committee member: never listed anywhere (public committee list, Team page). The public committee list shows titles, never roles or IDs.

## Before saying "done"
1. `npm test` is green. Add an attack test for any new endpoint (anonymous, student, tampered token, bad input).
2. Open both sites in light and dark, desktop and 390px mobile.
3. Try to break your own change, fix it, try again.

## Pre-launch checklist
- Every API route checks login AND role; staff routes use `requireStaff`.
- No secret in the browser (View source, search `sk-`, `key`, `secret`). `.env` is in `.gitignore` and never committed (rotate anything that was).
- Login has a lockout. Error pages show no stack traces. HTTPS everywhere. Atlas backups on.
- Rotate any credential that ever appeared in git history.

## Security self-audit prompt (paste into Claude Code before launch)
```
You are a security reviewer. Read this whole project and check, one point at a time, with PASS / FAIL, the file name, and the fix:
1. Database: is every write behind a server-side auth/role check? Any query built from raw req.body/req.query?
2. Secrets: any API key, password or secret in frontend code, in git history, or missing from .gitignore?
3. Access control: does every route check login AND that the data belongs to this user / this role?
4. Login: rate limit or lockout on wrong attempts?
5. Input: NoSQL injection, XSS (innerHTML without escaping), unsafe URLs?
6. Headers/CORS/HTTPS/error leakage?
Report first. Fix only after I say OK, and do not break any feature.
```
