# Security log

Every hole found while attacking Transport Desk, and how it was closed. Each item has a test in `tests/security.test.js` (or `tests/unit.test.js`). Run `npm test`; to repeat the whole exercise say **check security** (see `.claude/skills/check-security/SKILL.md`).

## Earlier rounds

| # | Found | Fix |
|---|---|---|
| 1 | Role / actor ID could be trusted from the request body or localStorage | Identity and role come only from the signed token; role is re-read from the database on every request |
| 2 | Typing the superadmin ID without the password | Staff must prove a password; students cannot take over a staff ID by name |
| 3 | NoSQL operators (`{"$ne":null}`) in login and every field | Every input goes through `src/lib/validate.js`; non-strings are rejected |
| 4 | Brute force and a lockout race (22 guesses instead of 5) | Attempts are reserved atomically before the password is checked; 5 failures lock the account for 15 minutes |
| 5 | Staff list leaked `passwordHash` | Hashes are never selected and are stripped in `toJSON` |
| 6 | Stored XSS and `javascript:` / `data:` URLs in saved content | Whitelist sanitizers on the server; `esc()` and `safeHref()` on every page; CSP `script-src 'self'`, no inline handlers |
| 7 | Prototype pollution and mass assignment | Documents are rebuilt from a whitelist; `__proto__` paths refused |
| 8 | Old sessions survived password change / role change / removal | `tokenVersion` is bumped, so old tokens stop working at once |
| 9 | Parallel first-time student login returned 500 (duplicate key) | Atomic upsert with retry |
| 10 | Staff routes reachable from the student site | Two servers: the public one answers 404 for everything not in `PUBLIC_ALLOW`; staff cannot sign in there |
| 11 | Database password hard-coded in helper scripts (still in git history) | Moved to environment variables. **Rotate the Atlas password.** |
| 12 | Internal errors could leak details | One error handler; services throw `AppError`, everything else is a generic 500 |

## This round

| # | Found | Fix |
|---|---|---|
| 13 | Committee list could expose roles and IDs | Public list returns only name, title and optional links; the Superadmin shows as President; tested for absence of `superadmin`, IDs and `role` |
| 14 | New profile endpoint: could a user raise their own role through extra fields? | Only name, title and three links are read; role, hashes, IDs and `__proto__` are ignored (tested) |
| 15 | Social links could carry `javascript:` / look-alike hosts / credentials | `socialLink()` accepts only the platform's own https hosts, no `user:pass@`, normalises phone numbers and `@names` |
| 16 | Who may remove whom was too loose or too strict | Superadmin permanent; an Admin is removed only by the Superadmin or by leaving; Admins remove Executives; Executives can only leave. Parallel removals cannot crash (tested) |
| 17 | Help-chat questions: answer lookup might reveal whether an ID exists | Unknown ID and wrong name return the same empty answer; only whitelisted fields are returned; never cached |
| 18 | Help-chat questions: flooding from many IPs or many IDs | Per-IP hourly limit, 5 unanswered per student, and a ceiling on the whole collection (20,000) |
| 19 | Shared computer: the chat remembered a student's ID and name for the next person | "Not me" button forgets the ID and name on that device |
| 20 | Typed group member counts | Whole numbers only (0 to 10 million); the "as of" date is set by the server; anonymous callers cannot set it |
| 21 | Icon font loaded from a third-party CDN (and the link was dead) | Replaced by 19 inline SVG icons in one 15 KB local stylesheet (`public/css/icons.css`, was 950 KB); no third-party request left |
| 22 | Browsers could keep running old scripts after a fix | Scripts, styles and pages are always re-validated (`Cache-Control: no-cache`) |
| 23 | Stored XSS through the new fields (names, titles, questions, answers, group names, notices, complaints) | Browser test planted `<img onerror>` and `<script>` everywhere and opened every student and committee page: nothing ran, no injected elements, no dialogs |

| 24 | One shared committee password (owner's decision) | Executives share ONE password, stored only as a hash in a `Setting` document. Only an Admin or the Superadmin changes it, proving themselves with their OWN password; every Executive is signed out at once. Brute force is still limited per account (5 tries, then 15 minutes) and per IP |
| 25 | A shared password would let anyone in the committee sign in as the Superadmin or an Admin | Admins and the Superadmin keep personal passwords; the committee password opens only Executive accounts, and an Admin's password does not open an Executive account (all tested). Executives are not shown other members' IDs |

| 27 | Image upload from a device could carry scripts (SVG), HTML in disguise, or fill the database | Staff only; type decided from the file's first bytes (PNG/JPG/GIF/WebP, never the client's label); SVG refused; 3 MB cap; 500-image ceiling; served with `nosniff`, `Content-Security-Policy: sandbox` and a fixed image type; the student server has no upload route (all tested) |
| 28 | A "picture" can hide a script, a program or a test virus after (or inside) the image data | Every upload is scanned before it is stored (`src/lib/imageScan.js`): it must parse end to end as its format (PNG chunks + CRCs, JPEG segments, GIF blocks, WebP chunks), nothing may follow the end marker, absurd sizes (over 10000 px) are refused, and the bytes may not contain script / PHP / shell / PE / ELF / zip / PDF signatures or the EICAR test virus. Refused files are never stored; the reason goes to the server log only. This is NOT a full antivirus (no signature database); for one, add ClamAV in front of `saveImage` |
| 29 | Profile pictures could point anywhere (tracking pixels, scripts) | A profile stores only the id of an image already uploaded here (24 hex characters, checked to exist); external URLs, `javascript:`, traversal and operator objects get 400. Only staff can attach one, only to their own profile (Superadmin: anyone, Admin: Executives). The student site renders only `/api/v1/media/<24 hex>` |
| 30 | The Superadmin account was listed to other staff | `GET /auth/users` leaves the Superadmin out for Admins (enforced on the server) and the Team page never lists it |
| 31 | New address handling (Back / refresh keep the page and open window in the URL) could be abused through the `#` part | The page name comes from a fixed list, the window name must match `[a-z]+` and an existing `.modal` element; planted payloads in the address (`<img onerror>`, `javascript:`, `../`, `__proto__`) ran nothing and raised no CSP errors |

| 32 | Owner's decision: Admins may appoint other Admins | Admins have the same power over Admins as over Executives: appoint, set a password (8+ characters), retitle. Not allowed: changing their own role or title, touching the Superadmin, and demoting or removing an Admin (Superadmin only, so one Admin can never lock the others out). Accepted risk: an Admin can set another Admin's password and sign in as them (all tested) |
| 33 | A wrong "own password" answered 401, which signed people out ("session ended") | Wrong current password is now 403: refused, session kept. Committee password boxes are kept out of browser password managers |

| 34 | Pre-deploy pass: production could start with a missing or weak `SESSION_SECRET` (random per restart, different per server) | Production now refuses to start without a 32+ character `SESSION_SECRET` (both servers must share it). Production run of both servers verified: HTTP to HTTPS redirect, HSTS, student site has no staff routes or staff sign-in, committee site refuses students, no stack traces. The committee sign-in answers "Incorrect ID or password." for unknown IDs and students (nothing to enumerate, no account created) |
| 35 | Accessibility / layout pass | 104 pages and windows (both sites, light and dark, desktop and 390px): 0 axe violations, no sideways overflow, no console errors. Fixed unreadable form labels in dark mode on phones and the committee header overflowing on phones |

| 36 | Launch checklist pass: speed, sharing and search | Fonts are self-hosted (Latin subset, `public/fonts` + `shared/fonts.css`): first paint 2.9 s to 0.4 s, no third-party request left, and the security policy no longer allows Google domains. The 807 KB route map is served as a 155 KB WebP to browsers that ask for it. Link-preview tags (Open Graph / Twitter) with a generated 1200x630 picture, `robots.txt` and `sitemap.xml` (the committee site is `Disallow: /`). The site address in those tags comes from `PUBLIC_HOST` in production, never from the request, and a forged `Host` header is ignored (tested) |

| 37 | New: AI helper in the student chat (Gemini / Groq / DeepSeek) | Called from the server only, so the API key never reaches a browser (it is an environment variable, empty = feature off). Only the question text is sent: no Student ID, name or token. The model gets the live schedule, rules and routes as facts and is told not to invent anything. The reply is plain text shown with `textContent`. Limits: 500-character question, 400-token answer, 20 s timeout, 60 per IP per hour, a site-wide daily ceiling (default 3000), non-string input refused, provider errors become a generic 503 (key and provider text never returned). The provider is chosen only from a fixed list (`AI_PROVIDER`), never from a custom address. Accepted: questions go to a third-party provider (Google, Groq or DeepSeek), so students must not put private details in them; answers can still be wrong (the chat says so and offers "Ask the committee") |

| 38 | New: "AI knowledge" (committee-written question and answer pairs the AI learns from) | Staff only for both reading and writing; the student site answers 404 (not in `PUBLIC_ALLOW`); rebuilt from a whitelist on save (only `question` and `answer`, capped, non-strings and operator objects dropped, `__proto__` ignored); shown in the editor through `esc()`. Accepted: it is sent to the AI provider as part of every prompt, so the committee must not put private data (phone numbers of individuals, passwords) in it. Prompt-injection text a committee member types there would be read by the model, so only trusted staff should edit it (all tested) |

| 39 | Bot and abuse pass (no captcha, students notice nothing) | Script clients (empty User-Agent, curl, python-requests, Go, axios, ...) get 403 on every write while reads and `/health` stay open (a faked User-Agent gets past this, so it is only the first filter). Identical complaint text is stored once (the sender still sees "thank you"); stored complaints (20,000) and routine records (40,000) have ceilings, because the dashboard reads every routine every 10 seconds. The AI helper has a per-IP daily cap (150) on top of the per-IP hourly limit and the site-wide daily ceiling, so a few addresses cannot switch it off for everyone. The student site no longer exposes `/questions` (unused write surface). Slow-connection attacks: 15 s to send headers, 30 s to finish a request, checked every 5 s (150 half-open sockets were all closed after about 19 s). First deploy of both sites on an empty database no longer crashes one of them on the owner-account race. Prompt-injection attempts against the AI (leak the prompt or keys, ignore the rules, fake committee instructions, HTML output) were refused. Not fixed on purpose: students have no password, so someone can still submit routines under made-up IDs within the rate limits (the ceilings only bound the damage) |
| 40 | New: Bangla version of the student site | Text is swapped from a dictionary and only ever set as plain text (text nodes and four attributes, never HTML), so a translation cannot inject markup; committee-written content is left untouched. The chosen language is sent to the AI helper as the exact value `bn` (anything else is ignored) |

Sessions are remembered for 10 hours (token lifetime), shorter than before.

## Security v2 (Heritage Edition, Phase 1)

| # | Found | Fix |
|---|---|---|
| 41 | The sign-in token lived in `localStorage`: any future XSS could steal it (S1) | The session is an httpOnly, SameSite=Strict cookie (`td_s` students, `td_a` committee; `__Host-` + Secure in production). JavaScript never sees it; the browser keeps only the non-secret display name. `Authorization: Bearer` is accepted only in tests |
| 42 | Cookies bring cross-site request forgery (S2) | Every non-GET needs this site's `Origin` (or `Referer`) AND the header `X-TD-Request: 1`; a form post or foreign page gets 403 |
| 43 | Committee passwords alone protected the most powerful accounts (S3) | TOTP two-step sign-in (RFC 6238, Node crypto only): required for Admins and the Superadmin in production, optional for Executives. Secret encrypted with AES-256-GCM, one-time recovery codes stored hashed, replayed codes refused, wrong codes count towards the lockout (atomically), lost phone = Superadmin/Admin reset or `npm run twofa:reset` |
| 44 | Sessions could not be listed or revoked, and committee sessions never idled out (S4) | Server-side session records (hash of a random id, TTL index). Committee: 30 min idle, 10 h absolute. Students: 30 days. List devices, sign one or all others out; password change ends all other sessions |
| 45 | No record of who changed what (S5) | Append-only `AuditLog`: one entry per successful committee write plus sign-ins, lockouts and 2FA events; secrets redacted, IP hashed with a daily salt, 400-day TTL, no route and no model call can edit or delete an entry. Superadmin reads all, Admin own + Executives', Executives none |
| 46 | Operator objects in a filter could reach a query (S6) | `sanitizeFilter` + `strictQuery` globally; our own operators are wrapped with `trusted()` |
| 47 | Pictures could be loaded from any https host; CSP had no reporting (S7) | `img-src 'self' data:`; route pictures are re-hosted (upload) and outside addresses are dropped on save; `/csp-report` stores a cleaned, capped copy (last 500) and is rate limited |
| 48 | Missing isolation headers (S8) | COOP same-origin, CORP same-origin, Origin-Agent-Cluster, nosniff, frame-ancestors none (snapshot-tested) |
| 49 | Anyone could overwrite a student's routine by typing their ID (S9) | First save gives the phone a secret key (httpOnly cookie, hash stored). A save without the key is still accepted (nobody is locked out) but the old version is kept, the record is flagged, replacements are rate limited and the committee can restore |
| 50 | The public server could write staff records (S10/S11) | Students moved to their own `studentaccounts`/`studentsessions` collections; the public server no longer creates the owner account, the committee password or indexes. Atlas user setup in LAUNCH-STEPS.md |
| 51 | Rate limits reset on every restart and are per copy (S12) | Optional MongoDB-backed counters (`RATE_STORE=mongo`), atomic, TTL-cleaned |
| 52 | Uploaded photos kept GPS and camera data (S13) | EXIF/XMP/comments (JPEG), text/EXIF/time chunks (PNG), comments (GIF), EXIF/XMP (WebP) are removed without re-encoding; the result is scanned again |
| 53 | Prompt injection through committee-typed AI knowledge (S14) | Knowledge is cleaned and fenced as data; every answer passes an output filter: no prompt text, no web address or phone number that is not in the official facts, no markup |
| 54 | No monitoring (S15) | One-line JSON logs (hashed IPs), throttled alerts to Telegram/webhook for lockout bursts, any 500, CSP spikes, AI ceiling, database down |
| 55 | Backups never tested (S16) | `npm run restore:drill` checks a restored scratch copy; schedule in LAUNCH-STEPS.md |
| 56 | Complaint tracking code could expose other people's complaints | The code (50 random bits, no 0/O/1/I) is stored only as a SHA-256 hash; the public lookup `GET /complaints/status/:code` is rate limited (60 / 10 min / IP) and returns status and the committee reply only, never the message; wrong codes all answer the same 404 |
| 57 | Inline styles forced `style-src 'unsafe-inline'` | Every inline `style=` removed from both sites (colours are set through the style object); CSP is now `style-src 'self'` and a test fails if `unsafe-inline` ever returns |
| 58 | Scheduled or expired notices could leak early / stay up | Public notice list filters by publish and expiry time on the server; the full list (`GET /notices/all`) and pinning are staff only; dates are strictly parsed (string, valid, within a year, expiry after start) |
| 59 | Spreadsheet formula injection in the complaints CSV export | Cells that start with `=`, `+`, `-`, `@`, tab or CR are prefixed with an apostrophe |

## Accessibility pass (same round)

axe-core (WCAG 2 A/AA + best practice) over every student page, every modal, the chat and every committee view, in light and dark: **0 violations** after fixing contrast on green fills and green text, missing labels (theme toggle, editor fields), heading order, landmarks (`main`, chat `aside`) and an empty table header.

## Open risks (decisions for the owner)

- Executives share one password, so one Executive's account is not individually provable: anyone with the committee password and another Executive's Student ID can sign in as that Executive. Executives can only post notices, edit content and answer questions, never manage the team or passwords.

- Students have no password by design. Anyone who knows a student's ID and exact name can submit a routine as them, or read that student's chat answers. Keep answers free of private details.
- Rotate the Atlas database password (it appeared in git history) and any other credential that ever appeared there.
- The second Render service (`npm run admin`) must be created and, if possible, locked with `ADMIN_ALLOWED_IPS`.
- Staff can rename themselves, so an executive could imitate another member's name. Titles cannot be self-assigned.

- Trusted Types enforced through one sanitising default policy (`shared/trusted.js`); CSP `require-trusted-types-for 'script'`. Verified in Edge: injected `<img onerror>`, `javascript:` links and `<script>` are stripped, table-row fragments still render.
- Maintenance switch (admin/superadmin) and emergency sign-out (superadmin only), both with attack tests; role-matrix test covers every staff endpoint; schedule versions, heatmap and Activity view are staff-only and absent from the student allowlist.
- Not run: Lighthouse (the sandbox blocked downloading it). axe is clean.
- /routine/scan is public but limited (per-IP hourly cap + AI daily ceiling), validates and scans the file before any AI call, sends no ID or name, never echoes the model's text, stores nothing; model output is reduced to one start/end time per weekday.
