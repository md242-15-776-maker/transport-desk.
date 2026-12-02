# Transport Desk

Campus bus tool for Daffodil International University students: submit a class routine, see live bus demand,
read the schedule, route maps, rules, notices and community groups, ask the AI help chat, and send anonymous complaints.
The whole student site can be switched to Bangla (the button at the top). Tongi has its own button; every other route sits behind "Other routes".
The committee manages everything from a **separate, password-protected site**.

| Site | Who | Command | Default port |
|---|---|---|---|
| **Student site** | everyone (no password) | `npm start` | 5000 |
| **Committee site** | executives, admins, superadmin | `npm run admin` | 5001 |

Stack: Node 20+, Express 5, MongoDB (Mongoose). The front-end is plain ES modules, so there is no build step.

## Quick start

```bash
npm install
cp .env.example .env     # then fill in MONGO_URI, SESSION_SECRET, SUPERADMIN_PASSWORD, COMMITTEE_PASSWORD
npm start                # student site AND committee site at http://localhost:5000/admin/ (local dev only)
npm test                 # unit + security tests (no database or setup needed)
```

With no reachable MongoDB, development mode starts a throw-away in-memory database automatically.
Production never does that: it exits instead of silently losing data.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Student site (in production: public mode, no staff endpoints) |
| `npm run admin` | Committee site (separate process / port / URL) |
| `npm run dev`, `npm run dev:admin` | Same, restarting on file changes |
| `npm test` | All tests (`tests/unit.test.js`, `tests/security.test.js`) |
| `npm run db:inspect` | Show collections with a sample document each |
| `npm run db:seed -- --confirm` | Add 1,000 fake students (`seed-` IDs) for demos |
| `npm run db:clear -- --confirm` | Remove only the fake students (`--all` removes every routine) |
| `npm run schedule:apply` | Replace the saved bus schedule with the Fall 2026 one in `src/config` (dry run; add `-- --confirm` to write to `MONGO_URI`) |
| `npm run rules:update` | Keep four original rules, drop the other five, add the seating rules (dry run; add `-- --confirm`) |
| `npm run committee:seed` | Check `scripts/committee-roster.json` on a throw-away database (add `--confirm` to write to `MONGO_URI`) |

## Folder structure

```
server.js              student site entry point        admin-server.js   committee site entry point
src/
  app.js               builds the Express app (modes, middleware, static sites)
  start.js             connect DB -> ensure superadmin -> listen
  config/              index.js (the ONLY place that reads env) · constants.js · defaults.js · database.js
  middleware/          auth · security (helmet/CSP/https) · rateLimiters · publicGate · errorHandler · asyncHandler
  routes/              one thin *.routes.js per feature + index.js (versioned API router)
  services/            all business logic (auth, content, routine, complaint, question, media, stats). No HTTP in here.
  models/              Mongoose schemas
  lib/                 pure helpers: validate · sanitizers · demand · crypto · imageType · imageScan
  errors/AppError.js   errors with a message that is safe to show users
public/                the STUDENT website  (index.html, css/, fonts/, js/main.js + js/features/*)
admin/                 the COMMITTEE website (index.html, admin.css, js/main.js + js/views/*)
shared/                front-end modules both sites import: dom.js · api.js · store.js · fonts.css
scripts/               db.js (inspect / seed / clear) · seed-committee.js · prune-css.js (finds dead CSS)
tests/                 unit.test.js · security.test.js (the "hacker" suite)
docs/                  ARCHITECTURE.md · LAUNCH-STEPS.md (do this to go live) · SECURITY-LOG.md · route-map-sources/
```

## Deploying (Render)

Two web services from this one repository, sharing the same database:

1. **Student site**: start command `npm start`
2. **Committee site**: start command `npm run admin`

Set these environment variables on both (see `.env.example`): `NODE_ENV=production`, `MONGO_URI`,
`SESSION_SECRET` (32+ random characters, the SAME on both; the server refuses to start without it),
`SUPERADMIN_PASSWORD`, `COMMITTEE_PASSWORD`, `PUBLIC_HOST`. On the student site also set `ADMIN_URL`.
Optionally set `ADMIN_ALLOWED_IPS` on the committee site. Step by step: [docs/LAUNCH-STEPS.md](docs/LAUNCH-STEPS.md).

## Security in one minute

- Students never need a password. Committee members sign in **only on the committee site**.
- The student server literally has no staff endpoints (they answer 404), so it cannot be used to guess or lock out committee passwords.
- Identity is a signed token; the role is re-read from the database on every request. Passwords are scrypt-hashed.
- Everything user-supplied is validated and rebuilt from a whitelist; everything rendered is escaped; the CSP forbids inline scripts.
- Uploaded pictures are checked against the real file format and scanned for hidden scripts and programs before they are stored.
- Bots: no captcha. Rate limits, a daily ceiling and per-IP cap on the AI helper, script clients refused on writes, duplicate-complaint and size ceilings, slow-connection timeouts.
- The AI helper (Gemini, Groq or DeepSeek, key only in `AI_API_KEY` on the server) learns from the **AI knowledge** page the committee fills in, and refuses to leak its instructions.
- `npm test` contains 105 tests, many of them attacks (forged tokens, NoSQL injection, XSS, race conditions, path traversal, bad uploads).

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [CLAUDE.md](CLAUDE.md).
