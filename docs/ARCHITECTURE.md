# Architecture

## The big idea

Two websites, one API, one database.

```
Students  --> student server (public mode) --\
                                              >-- MongoDB
Committee --> admin server  (admin mode)  ---/
```

Both servers run the same code (`src/app.js`) in a different **mode**:

| Mode | Serves | API |
|---|---|---|
| `public` | `public/` (student site) | only what `middleware/publicGate.js` allows: reads, routine and complaint submit, student login |
| `admin` | `admin/` (committee site) | everything, incl. staff sign-in and management; refuses student sign-in |
| `full` | both (`/` and `/admin/`) | everything. Local development only; refused in production |

## Backend layers

A request travels through these layers. Each layer only talks to the one below it.

```
route (src/routes)          parse the request, call ONE service function, send the response
  -> service (src/services) business rules; throws AppError; knows nothing about HTTP
    -> model (src/models)   Mongoose schemas
lib (src/lib)               pure helpers used by services (validate, sanitizers, demand, crypto)
middleware (src/middleware) cross-cutting: auth, security headers, rate limits, error handler
config (src/config)         env access, constants, seeded content
```

### Error handling

- Services throw `AppError.badRequest / unauthorized / forbidden / notFound / tooMany(message, extra)`. The message is safe to show.
- Routes wrap handlers in `asyncHandler`, so every error reaches `middleware/errorHandler.js`, the **only** place errors become responses.
- It maps AppError, bad JSON, too-large bodies, Mongoose validation/cast errors and duplicate keys to 4xx.
- Anything else is a bug: it is logged on the server and the client only sees "Something went wrong". No stack traces or internals ever leave the server.

### Configuration

Only `src/config/index.js` reads `process.env`. Values are getters, so they are read when used.
Domain constants (roles, days, bus times, stations) live in `config/constants.js`; models, validators and services all import them, so nothing is declared twice.
Content seeded on first launch lives in `config/defaults.js`.

### API

Versioned: `/api/v1/...`, with `/api/...` kept as an alias.

| Method + path | Who | Notes |
|---|---|---|
| `GET /mode` | anyone | `{ mode, adminUrl }` |
| `POST /auth/login` | anyone | students: ID + name. Executives: own ID + the ONE committee password. Admins and the Superadmin (ID 096): own ID + personal password. Staff sign in on the admin site only |
| `POST /auth/logout`, `GET /auth/me` | signed in | logout revokes the token on the server |
| `GET /auth/team` | staff | read-only team list for every staff member (Executives included): name, title, role, picture; no IDs, no Superadmin |
| `GET /auth/committee` | anyone | name, title and optional social links only (the Superadmin is never listed) |
| `POST /auth/committee-password` | admin, superadmin | change the ONE password the Executives share; the changer proves themselves with their OWN password. Signs every Executive out |
| `POST /auth/change-password` | admin, superadmin | your own password |
| `PATCH /auth/profile` | staff | name, title, optional WhatsApp/Instagram/Facebook. Own profile always; Superadmin edits anyone; Admin edits Executives; titles never self-set (except Superadmin) |
| `GET /auth/users` | staff | superadmin: whole team; an admin: the team without the Superadmin; an executive: only themselves |
| `POST /auth/assign-role` | admin, superadmin | an Admin is created with a personal password; an Executive needs none; executives cannot call it. Admins and the Superadmin may appoint Admins and Executives and set an Admin's password; only the Superadmin can demote or remove an Admin |
| `DELETE /auth/remove-user` | staff | Superadmin never removable; Admin removed only by Superadmin or by leaving; Executive removed by Admin/Superadmin or by leaving |
| `GET /notices`, `/schedule`, `/routemaps`, `/rules`, `/groups` | anyone | read |
| `GET /notices/all`, `POST /notices` (optional `pinned`, `publishAt`, `expiresAt`), `PATCH /notices/:id/pin`, `DELETE /notices/:id`, `PUT /schedule`, `PUT /routemaps`, `PUT /rules`, `PUT /groups` | staff | groups must be Messenger/Facebook https links |
| `GET /schedule/versions`, `POST /schedule/versions/:id/restore` | staff | last 20 saved schedules; restoring saves a new version (rollback is itself undoable) |
| `POST /routine/scan` (raw image body) | anyone, limited | the AI reads a class-routine picture and returns suggested bus choices (`{routine, found}`); nothing is stored; max 2 MB; `SCAN_PER_HOUR` per IP plus the AI daily ceiling |
| `GET /admin/heatmap` | staff | going-bus demand by day and time slot: counts only |
| `GET /admin/maintenance`, `PUT /admin/maintenance` | admin, superadmin | while on, the student site answers every write (except sign-in/out and CSP reports) with 503; reading still works |
| `POST /admin/emergency-signout` | superadmin | ends every other committee session |
| `GET /admin/routine-flags`, `POST /admin/routine-flags/:id/restore\|dismiss` | staff | routines saved from a device without the key |
| `GET /admin/audit`, `GET /admin/csp-reports` | admin, superadmin | read only |
| `POST /routine`, `GET /demand` | anyone | routine is rate limited; demand returns counts only |
| `POST /complaints` | anyone | anonymous, honeypot + rate limited; answers with a tracking `code` (stored only as a hash) |
| `GET /complaints/status/:code` | anyone | status + committee reply for the holder of the code; rate limited; nothing else is returned |
| `GET /complaints`, `PATCH /complaints/:id/resolve`, `PATCH /complaints/:id/reply` (status + reply), `DELETE /complaints/:id` | staff | |
| `POST /questions`, `POST /questions/mine` | committee site only | older help-chat questions (student ID + name + question). The student site no longer has these: the chat uses the AI helper and never collects questions |
| `POST /ask` | anyone | AI helper (Gemini by default, or Groq / DeepSeek via `AI_PROVIDER`; called from the server only). Body `{ question }`, nothing identifying is sent. Rate limited per IP, daily site-wide ceiling, 503 when `AI_API_KEY` is not set (the chat then falls back to built-in answers and the committee inbox) |
| `GET /knowledge`, `PUT /knowledge` | staff | the AI helper's "brain": question + official answer pairs (max 150, 200 / 1200 characters). Never served to students; the AI service reads it on the server. Saving refreshes the AI's cached facts at once (`lib/factsVersion.js`) |
| `GET /questions`, `PATCH /questions/:id/answer`, `DELETE /questions/:id` | staff | the committee inbox and replies |
| `POST /media` | staff | upload a PNG/JPG/GIF/WebP (max 3 MB, scanned for hidden scripts, programs and corrupt data before it is stored) as the raw request body; returns `{ url }`. Type is checked from the bytes; SVG refused |
| `GET /media/:id` | anyone | serves an uploaded picture (sandboxed, nosniff, cached forever) |
| `GET /admin/stats` | staff | dashboard numbers |

### Adding a feature (the recipe)

1. **Model** in `src/models/Thing.js` (use constants from `config/constants.js`).
2. **Sanitizer** in `src/lib/sanitizers.js` if staff or students send structured data.
3. **Service** in `src/services/thing.service.js`: the rules, throwing `AppError`.
4. **Routes** in `src/routes/thing.routes.js`: thin; use `requireStaff` for anything the committee only may do.
5. Mount it in `src/routes/index.js`.
6. If students should reach it, add it to `PUBLIC_ALLOW` in `middleware/publicGate.js`. Otherwise it stays admin-only (404 on the student site).
7. Add tests: anonymous, student, tampered token and bad-input cases in `tests/security.test.js`; pure logic in `tests/unit.test.js`.

## Front-end

No framework and no build step: native ES modules (`<script type="module">`), allowed by the CSP (`script-src 'self'`).

```
public/js/nav-history.js, features/pages.js  the classic student site: a hero home page, "Submit routine" and "Dashboard" pages, and modal windows (Notice, Schedule, Routes, Rules, Groups, Complain, Committee, Profile)
public/css/base.css, components.css, polish.css, utility.css  the classic student design (Inter + Space Grotesk; green on cream by day, black and electric yellow at night). `utility.css` holds the small classes that replace inline style attributes (CSP style-src 'self'). shared/tokens.css gives the committee site the same colours and fonts.
shared/dom.js     $, esc (escape for innerHTML), safeHref, toast, withBusy, delegateClicks
public/js/i18n.js + i18n-bn.js   English / Bangla switch for the student site: a dictionary swaps plain text (never HTML), see below
shared/api.js     createApi({ getToken, onUnauthorized }) -> api(path, { method, body }); throws ApiError
shared/store.js   createStore (state + subscribe), createPersistedStore, createSessionStore
```

### State management

State lives in small stores (`createStore`); the DOM is a function of the store.

- **Session**: `createSessionStore("transport_session")` (student) / `"tdadmin_session"` (committee). Persisted; `session.subscribe(render)` updates the UI whenever sign-in changes.
- **Dashboard** (`public/js/features/dashboard.js`): `{ day, filter, data, loading }` store, `render(state)` draws it.
- **Committee editors** (`admin/js/editor.js`): `createEditor` holds `{ doc, draft, index, dirty }`. Typing writes into the draft through `data-bind` paths, the bottom bar follows `dirty`, Save sends the draft, Discard drops it. Schedule, Routes and Rules all use it.

### Structure

- `public/js/main.js` and `admin/js/main.js` only wire things together.
- One file per feature: `public/js/features/*.js`, `admin/js/views/*.js`. Each exports an `init...()` or `render(box)` plus an `actions` map.
- Clicks use `data-action="name"` and one delegated listener (`delegateClicks`). No inline handlers.
- Anything dynamic put into `innerHTML` goes through `esc()`; every URL through `safeHref()`.
- **Languages:** the student site is written in English. `public/js/i18n.js` swaps every text node and the placeholder / aria-label / title / alt attributes for the Bangla in `public/js/i18n-bn.js` (exact-text dictionary + patterns for numbers, dates and route names) and watches for new text, so features never think about languages. Unknown text (what the committee wrote) is left alone. **When you add visible text, add its Bangla to `i18n-bn.js`**; the Bangla unit test fails if the default rules, schedules or routes lose their translation. The committee site is English only.

## Conventions

| Thing | Convention | Example |
|---|---|---|
| Backend files | `feature.layer.js` | `auth.service.js`, `notices.routes.js` |
| Models | PascalCase singular | `User.js`, `RouteMap.js` |
| Front-end files | lower case, by feature | `features/rules.js`, `views/team.js` |
| Functions / variables | camelCase | `submitRoutine` |
| Constants | UPPER_SNAKE | `STAFF_ROLES` |
| CSS classes | kebab-case | `route-card`, `savebar` |
| `data-action` names | `feature-verb` kebab-case | `notice-post`, `rl-move` |
| Errors | `AppError` with a user-safe message | `AppError.forbidden("...")` |

## Trusted Types
`shared/trusted.js` (imported first by both `main.js` files) installs a `default` policy that parses every string headed for `innerHTML` in an inert `<template>`, drops dangerous tags, `on*`/`style`/`srcdoc` attributes and `javascript:`/`data:` URLs, and only allows same-origin script URLs. The CSP says `require-trusted-types-for 'script'; trusted-types default td-parse`. Keep using `esc()`: the policy is the second layer, not a replacement.

## Pictures
`shared/imageprep.js` opens any picture the browser can (PNG, JPG, WebP, GIF, AVIF, BMP, ICO and more), shrinks it and re-saves it as WebP/JPEG under the size limit, so phone photos and unusual formats upload fine. Used by the committee uploads (`admin/js/upload.js`) and the routine-picture scan. The server still detects the real type from the bytes and scans every file.
