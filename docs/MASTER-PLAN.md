# Transport Desk — Master Plan v2 ("Heritage Edition")

> **For Claude Code.** Put this file at `docs/MASTER-PLAN.md`. Read it together with `CLAUDE.md`, `README.md`,
> `docs/ARCHITECTURE.md` and `docs/SECURITY-LOG.md` before you touch anything. `CLAUDE.md` rules still win when
> they conflict with this plan, except where this plan explicitly says it changes a rule.
> Work **phase by phase**. Do not start a phase until the previous phase's "Done when" list is fully green.

---

## 0. Kick-off prompt (paste this into Claude Code)

```
Read docs/MASTER-PLAN.md, CLAUDE.md, README.md, docs/ARCHITECTURE.md and docs/SECURITY-LOG.md fully.
Then execute the plan phase by phase, starting at Phase 0. For each phase:
1. Make a short checklist from the phase's tasks (TodoWrite).
2. Implement. Run `npm test` after every meaningful change.
3. Run the phase's "Done when" checks yourself, including the browser checks (light/dark, 1440px and 390px).
4. Run the Red-Team Loop (section 9) for anything that touches the server, auth, input or output.
5. Run the Bug-Hunt Loop (section 10) for anything that touches the UI.
6. Update docs/SECURITY-LOG.md and docs/ARCHITECTURE.md.
7. Report in plain language: what changed, what you attacked, what broke and how you fixed it, what is left.
Never push. Commit only when I say so. Never weaken a security rule to make a feature work. Ask me before
any decision listed in section 12 ("Owner decisions").
```

---

## 1. Vision

**One sentence:** Transport Desk is the official-feeling, trustworthy timetable office of DIU transport — as calm and
legible as an old railway departure board, as fast and safe as a modern bank app.

| Principle | What it means in practice |
|---|---|
| **Students: zero friction** | No password, no email, no captcha, no extra step. Open → see my bus → done in under 5 seconds on a cheap Android on campus Wi-Fi. |
| **Committee: total control, total accountability** | Every change is permissioned, logged, reversible and attributable. |
| **Trust by design** | It should *look* like an institution (typography, rules, restraint), not like a startup landing page or an AI template. |
| **Security is a loop, not a feature** | Attack → fix → re-attack until a full pass finds nothing. Every hole becomes a permanent test. |
| **Bangla is first-class** | Every screen works and looks deliberate in Bangla, not like a translated afterthought. |

**Honest note on "never hacked":** no website is unhackable. The goal is *defence in depth*: many independent layers so that
one mistake is never enough, every known attack class has an automated test, and anything that slips through is
contained (least-privilege database users, audit log, fast token revocation, backups). Claude Code must state remaining
risks honestly instead of claiming "100% secure".

---

## 2. Ground truth: what exists today (do NOT rewrite)

- Node 20+, Express 5, MongoDB/Mongoose, vanilla ES modules, **no build step**. Two processes: `public` (students, port 5000)
  and `admin` (committee, port 5001), same DB. `PUBLIC_ALLOW` allowlist makes every staff route 404 on the student site.
- Layers: `routes` (thin) → `services` (all logic, throws `AppError`) → `models`. `src/config/index.js` is the only env reader.
- Security already done (keep all of it): HMAC tokens + `tokenVersion` revocation, scrypt, atomic lockout, whitelist
  sanitizers, `esc()`/`safeHref()`, strict `script-src 'self'`, magic-byte + structural image scanning, bot guard,
  layered rate limits, AI key server-side, slow-loris timeouts, HTTPS + HSTS, Host-header safety.
- Front-end: Inter + Space Grotesk + IBM Plex Mono, green/cream light theme, black/neon-yellow dark theme.
- Tests: `tests/unit.test.js`, `tests/security.test.js` (107 tests). `npm audit`: 0 vulnerabilities.

**Decision: keep the stack and architecture.** A framework rewrite (React/Next) would throw away 40 rounds of hardening
and add a build chain and a large dependency surface. All work below is evolution, not replacement.

---

## 3. Phase 0 — Safety first (do this before anything else)

### 3.1 Secrets were shared — rotate everything
The project folder was shared as a zip **including `.env`** with a live `MONGO_URI`, `AI_API_KEY` and `SUPERADMIN_PASSWORD`.
Treat them as leaked.
- [ ] Tell the owner to rotate: Atlas DB user password (create a new user, delete the old), AI provider key, superadmin
      password, and set a fresh `SESSION_SECRET` (this signs everyone out — fine).
- [ ] Add `scripts/pack.js` (`npm run pack`) that creates a share-safe zip: excludes `.env*` (except `.env.example`),
      `node_modules`, `.git`, `scripts/committee-roster.json`, logs. Document: "Never zip the folder by hand."
- [ ] Add `gitleaks` (or a small Node scanner) to `npm run check` that fails on anything secret-looking in tracked files
      and in git history.

### 3.2 Make the test suite runnable everywhere
`mongodb-memory-server` downloads a MongoDB binary at test time; in locked-down networks this fails and 81 of 107 tests
die in the setup hook (only the 26 pure tests run).
- [ ] Support `MONGOMS_SYSTEM_BINARY` / `TEST_MONGO_URI` (use a real local `mongod` or Docker if set).
- [ ] When no database is available, print one clear line ("DB tests skipped: no MongoDB binary") instead of 81 failures,
      but make CI **fail** if they were skipped (`CI=true`).
- [ ] Add `npm run check` = lint + `npm test` + `npm audit --omit=dev` + secret scan. This is the single gate.

### 3.3 CI (GitHub Actions)
- [ ] `.github/workflows/ci.yml`: Node 20 & 22, MongoDB service container, `npm ci`, `npm run check`.
- [ ] Weekly job: OWASP ZAP baseline scan against a locally started production-mode build of both sites.
- [ ] Dependabot (npm + actions), weekly, grouped.

**Done when:** `npm run check` is green locally and in CI with all 107+ tests actually running; a share-safe zip contains no secrets.

---

## 4. Phase 1 — Security hardening v2 (gaps found in review)

Each item: write the attack test first (watch it fail), fix, watch it pass, log it in `SECURITY-LOG.md` as #41, #42, ...

| # | Gap today | Fix | Test |
|---|---|---|---|
| S1 | Session token lives in `localStorage`, so any future XSS could steal it. | Move to an **httpOnly, Secure, SameSite=Strict cookie** named `__Host-td_s` (path `/`, no Domain). Keep `Authorization: Bearer` working only in tests. Delete token from `shared/store.js` (keep only non-secret `user` display info). | JS cannot read the cookie (`document.cookie` empty); requests without the cookie get 401. |
| S2 | Cookies bring CSRF risk. | For every non-GET: require `Origin` (or `Referer`) to equal the site's own origin **and** a custom header `X-TD-Request: 1` (forces a CORS preflight). Reject otherwise with 403. | Cross-origin form POST and `fetch` from a foreign origin both refused. |
| S3 | Staff accounts: password only. Shared executive password. | **TOTP 2FA (RFC 6238) required for superadmin + admins**, optional for executives (owner decides, section 12). Use Node `crypto` only (HMAC-SHA1, 30 s, ±1 step, replay-protected: store last used step). 10 one-time recovery codes, hashed. Secret encrypted at rest with AES-256-GCM using a key from `TOTP_ENC_KEY`. Phase 1b (optional): **passkeys/WebAuthn** for staff. | Wrong/expired/replayed code refused; lockout counts 2FA failures; recovery code works once. |
| S4 | Staff sessions last 10 h even if idle. | Staff: **idle timeout 30 min**, absolute 10 h. Students: keep 10 h (or longer, owner decides). Server-side "active sessions" list per staff user with "sign out everywhere". | Idle token refused after 30 min (fake clock). |
| S5 | No audit trail of committee actions. | `AuditLog` collection, append-only (no update/delete route at all): `{at, actorId, actorRole, action, target, before, after, ip(hashed), ua}`. Written in services for every write. Superadmin sees it in the admin dashboard; admins see their own + executives'. TTL 400 days. | Every write route produces exactly one log entry; no route can modify a log. |
| S6 | Defence in depth for injection. | `mongoose.set("sanitizeFilter", true)` and `strictQuery: true` globally, in addition to existing validators. | `{"$ne":null}`, `{"$where":...}` in every field still 400 and never reach a query. |
| S7 | `style-src 'unsafe-inline'`; `img-src https:` (any host). | Remove all inline `style="..."` (12 in the two `index.html` files, plus any set in JS strings) → classes / `el.style.x = ` via CSSOM (allowed). Then `style-src 'self'`. `img-src 'self' data:` + an explicit host list only if external route-map images are really needed (better: re-host them). Add `require-trusted-types-for 'script'` + a tiny Trusted Types policy wrapping `esc()`. Add `report-to` endpoint (rate-limited, stores last 500 reports). | CSP header snapshot test; browser run shows 0 CSP violations on every page. |
| S8 | Extra headers. | `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `Origin-Agent-Cluster`, `X-Content-Type-Options` (already via helmet), HSTS `preload` once the domain is final. | Header snapshot test. |
| S9 | Anyone can submit/overwrite a routine under any student ID (no password by design). | **Device edit-key, zero friction:** on first routine save the server issues a random 32-byte key in an httpOnly cookie and stores its hash on the routine. Later overwrites of that ID need the same key. Lost device? The student re-submits and the committee sees a "replaced" flag, or an admin can reset. No password, no extra step for the normal case. | Second device cannot overwrite silently; same device can. |
| S10 | Public and admin servers share one DB user with full rights. | **Least privilege:** two Atlas users. `td_public`: read on content collections, write only on `students`, `routines`, `complaints`, `questions`. `td_admin`: readWrite all. Requires S11. Document in `LAUNCH-STEPS.md`. | Integration test with two users on a local mongod with auth enabled. |
| S11 | Student accounts live in the same `users` collection as staff, so the public server must be able to write staff records. | Split: `Student` accounts → `students` collection; `User` stays staff-only. Migration script with dry run + `--confirm`. The public server never writes `users`. | Public-mode code path has no write to `users` (test by giving the public test DB user no rights on it). |
| S12 | Rate limits are in-memory per process. | Fine for one instance each. Add a note + an optional Mongo-backed store (`rate-limit-mongo` or a 40-line custom store) behind `RATE_STORE=mongo` for when Render scales out. | Limiter still works with the Mongo store. |
| S13 | Uploaded images keep their metadata. | Strip EXIF/metadata on save (re-encode with `sharp` only if `npm audit` stays 0; otherwise strip APP1/tEXt chunks manually in `imageScan.js`). | GPS EXIF from a test JPEG is gone after upload. |
| S14 | AI prompt injection through committee "AI knowledge". | Wrap knowledge in clearly delimited data blocks, strip control chars, cap total size, and add an output filter that refuses replies containing URLs not on an allowlist, phone numbers not in the committee list, or the system prompt text. | Injection corpus test (20 prompts) all refused. |
| S15 | Monitoring. | Structured JSON logs (no PII: hash IPs with a daily salt). Alerts (email/Telegram webhook, env-configured) for: 5+ account lockouts/hour, any 500, CSP reports spike, AI daily ceiling hit, DB down. | Unit test for the alert throttle. |
| S16 | Backups. | Atlas continuous backup ON; monthly **restore drill** script restoring into a scratch DB and running `db:inspect`. | Documented in `LAUNCH-STEPS.md`. |

**Done when:** all S-items have tests, `SECURITY-LOG.md` updated, and a full Red-Team Loop pass (section 9) finds nothing.

---

## 5. Phase 2 — Design system: "Heritage Transit"

### 5.1 Concept
A 1950s–70s **railway timetable office** reinterpreted for 2026: printed-paper warmth, ruled tables, brass details,
confident serif headlines, monospaced departure times — but with modern spacing, motion and accessibility.
Student site = **the station hall** (warm, open, readable). Admin site = **the dispatch office** (denser, ledger-like, calm).

### 5.2 Anti-"AI template" rules (hard rules — reject your own output if it breaks one)
- No gradient blobs, glassmorphism, neon glow, floating 3D shapes, or purple/blue gradients. Remove `--blob-*` and the neon
  yellow dark theme.
- No generic "hero + three feature cards with icons" layout. No emoji as icons. No stock illustrations of people.
- No centred everything. Use a real grid with asymmetry, rules (lines) and margins like a printed page.
- No more than **2 typefaces per script** + one mono for figures. No random font sizes: only the scale below.
- Copy is short, specific and human ("Next bus to Tongi: 2:40 PM, gate 3"), never "Seamlessly manage your journey".
- Shadows are rare and soft; structure comes from lines, paper tone and spacing.

### 5.3 Tokens (`shared/tokens.css`, imported first by both sites)

**Colour — light ("Day timetable")**
| Token | Hex | Use |
|---|---|---|
| `--paper` | `#F4EEE1` | page background (warm ivory) |
| `--paper-2` | `#EBE3D2` | panels, table stripes |
| `--card` | `#FBF8F1` | cards |
| `--ink` | `#1C1B18` | text |
| `--ink-2` | `#55524A` | secondary text |
| `--rule` | `#CDBFA5` | hairlines, table rules |
| `--green` | `#1E3B2C` | primary (bottle green): header band, primary buttons |
| `--brass` | `#A8844C` | accents, focus ring, active tab underline (never small text) |
| `--oxblood` | `#7B2D26` | alerts, "cancelled", destructive |
| `--ok` | `#2E5E3E` | "on time", success |

**Colour — dark ("Night depot")**: `--paper #12110E`, `--paper-2 #1A1915`, `--card #1F1D18`, `--ink #ECE5D4`, `--ink-2 #A49D8C`,
`--rule #3A362C`, `--green #3F7A5A` (lifted for contrast), `--brass #C9A46A`, `--oxblood #C2574C`, `--ok #6FA884`.
Every text/background pair must pass **WCAG AA (4.5:1 body, 3:1 large)** — write a tiny script `scripts/contrast.js` that checks all token pairs and fails CI.

**Typography (all self-hosted woff2, OFL licences, subset Latin + Bengali)**
| Role | Latin | Bangla |
|---|---|---|
| Display / headings | **Young Serif** or **Gloock** (pick one after a side-by-side test page) | **Tiro Bangla** |
| Body / UI | **Public Sans** (variable) | **Noto Sans Bengali** (or Hind Siliguri) |
| Times, IDs, numbers | **IBM Plex Mono** (keep, tabular figures) | same (digits) |

Type scale (1.250, base 16px, min 15px on phones): 12 / 14 / 16 / 20 / 25 / 31 / 39 / 49. Line-height 1.55 body, 1.15 display.
Bangla gets +6% size and 1.7 line-height via `:lang(bn)`.

**Space & shape:** 4px base grid (4, 8, 12, 16, 24, 32, 48, 64, 96). Radius: 2px (inputs, tables), 6px (cards), pill only for status chips.
Hairlines 1px `--rule`; section dividers as a **double rule** (1px + 3px gap + 1px) — the signature motif.

**Motif details (what makes it "vintage classy" and recognisable):**
- Departure-board **split-flap animation** for the "next bus" time only (CSS steps, 300 ms, disabled under `prefers-reduced-motion`).
- Ticket-stub cards: a perforated edge (CSS radial-gradient mask) on the "My bus today" card and complaint receipts.
- Route badges styled like enamel station signs (green field, ivory serif letters, 2px brass inner border).
- Small-caps letter-spaced labels (`font-variant-caps: all-small-caps; letter-spacing: .06em`).
- A simple monoline bus/rail emblem as the logo (SVG, one colour), replacing the current yellow bus.

**Motion:** 150–220 ms, `cubic-bezier(.2,.7,.2,1)`. Only opacity/transform. Page transitions: none (instant). Respect reduced motion everywhere.

**Icons:** keep the local inline-SVG set (`icons.css`), redraw to a consistent 1.5px stroke, 20px grid.

### 5.4 Deliverables
- [ ] `shared/tokens.css`, `shared/typography.css`, `shared/components.css` (buttons, inputs, select, table.board, card, ticket, chip, tabs, modal, toast, empty state, skeleton).
- [ ] `/styleguide.html` on the admin site only (lists every component in light/dark, EN/BN). Not linked publicly.
- [ ] Remove dead CSS with `scripts/prune-css.js`; target < 60 KB total CSS per site.

**Done when:** style guide renders every component in 4 combinations (light/dark × EN/BN) at 390px and 1440px, contrast script green, axe 0 violations.

---

## 6. Phase 3 — Student site ("customer dashboard")

### 6.1 Information architecture
Top bar (green band): emblem + "Transport Desk" · language · theme · profile.
Phone: bottom quick bar with 4 items max: **Today · Schedule · Routes · Help**.

| Screen | Content | Notes |
|---|---|---|
| **Today** (home, default) | "My bus today" ticket card: next departure from my saved route with split-flap time + countdown, boarding point, return times; today's notices (pinned first); live demand for my slots | If no routine saved: one-line prompt "Save your routine to see your bus" + button. Loads in < 1 s on 3G (render from cached last data, then refresh). |
| **My routine** | Weekly grid (Sat–Thu), tap slots, save. Shows "Saved on this device" badge (S9). | Big tap targets (44px), works offline-first: queue save if offline. |
| **Schedule** | Timetable boards per region, Tongi first, "Other routes" accordion. Search by stop. Current/next row highlighted. | Print stylesheet (looks like a real printed timetable). |
| **Routes** | Route maps (WebP, lazy, zoom with pinch), stop list. | |
| **Notices** | List with date stamps, categories, pinned. | |
| **Rules** | Clean numbered rules, Bangla-perfect. | |
| **Committee** | Names, titles, links (never IDs/roles). | |
| **Help** | AI chat (existing), FAQ, "Ask the committee". | Clear "AI can be wrong" note. |
| **Complaint** | Anonymous form → **receipt ticket with a tracking code** (random 10 chars). Student can check status later with the code (Open / Seen / Resolved + committee reply). | Code is the only key; status endpoint returns status + reply only. Rate limited. Add to `PUBLIC_ALLOW` as GET only. |

### 6.2 Quality bar
- Lighthouse mobile: Performance ≥ 95, Accessibility 100, Best Practices 100, SEO ≥ 95.
- First load JS < 70 KB gzipped, CSS < 30 KB gzipped, fonts preloaded (max 2 files on first paint).
- PWA: manifest + service worker (cache shell + last schedule; network-first for API). Installable. Offline page in the same style.
- Every state designed: loading (skeleton), empty, error (with retry), offline, rate-limited.

---

## 7. Phase 4 — Admin site ("dispatch office")

Visually related but clearly **different**: denser tables, left sidebar, paper-2 background, ledger rules, no decorative motion.
Role-aware navigation — items the role cannot use are **not rendered** (server still enforces).

| Section | Superadmin | Admin | Executive | Content |
|---|---|---|---|---|
| **Overview** | ✓ | ✓ | ✓ | KPI strip (students with routines, today's demand peak, open complaints, AI answers today), demand heatmap (days × time slots), recent activity (from audit log) |
| **Complaints** | ✓ | ✓ | ✓ | Inbox with status workflow Open → Seen → Resolved, reply (shown to the student via tracking code), filters, bulk mark, export CSV |
| **Notices** | ✓ | ✓ | ✓ | Editor with live preview (EN/BN), schedule publish time, pin, expire date |
| **Schedule** | ✓ | ✓ | view | Table editor, **draft → preview → publish**, version history with one-click rollback, diff view |
| **Routes / Rules / Groups** | ✓ | ✓ | ✓/view | Existing editors restyled |
| **AI knowledge** | ✓ | ✓ | – | Q&A pairs, "test this question" box |
| **Questions** | ✓ | ✓ | ✓ | Help-chat inbox |
| **Team** | ✓ | ✓ (limited) | – | Appoint/remove per existing rules, titles, 2FA status column, force sign-out |
| **Audit log** | ✓ all | own + executives | – | Filter by actor/action/date, export |
| **Security** | ✓ | – | – | Active sessions, recent lockouts, CSP reports, AI usage, "sign out all staff" emergency button, maintenance mode switch |
| **My account** | ✓ | ✓ | ✓ | Profile, password, 2FA setup/recovery codes, my sessions |

Rules: every destructive action has a confirm dialog naming the target; every save shows a toast + appears in audit log;
unsaved-changes guard on every editor; keyboard shortcuts (`/` search, `g o` overview, `?` help); tables sortable and paginated (server-side, 50 rows).

**Done when:** each role tested end-to-end in the browser (create 1 account per role in a test DB), every server route
re-tested from every role + anonymous + tampered cookie (role matrix test, section 9).

---

## 8. Phase 5 — Performance, accessibility, i18n, SEO

- [ ] Image pipeline: all route maps WebP + AVIF, `width`/`height` set, `loading="lazy"`, `decoding="async"`.
- [ ] HTTP caching: hashed asset names are not possible without a build, so keep `no-cache` + ETag for JS/CSS (already),
      long cache for fonts/images.
- [ ] i18n: every string in the dictionary, no concatenated sentences, Bangla numerals option for times, `lang` attribute switches,
      a script that fails CI if an English key has no Bangla value.
- [ ] Accessibility: keyboard-only walkthrough of both sites, visible brass focus ring (3px), `aria-live` for countdown (polite, once per minute),
      dialogs with focus trap + Esc, skip link, form errors linked with `aria-describedby`, zoom 200% without horizontal scroll.
- [ ] SEO (student site only): title/description per view, structured data `Organization` + `WebSite`, OG image redesigned in the new style.

---

## 9. Red-Team Loop (run after every server-side change and at the end of each phase)

Extend `.claude/skills/check-security/SKILL.md` with the items below. Loop until a **full** pass finds nothing new.

1. **Baseline:** `npm run check`, secret scan of tree + history, `npm audit`.
2. **Role matrix test** (generate it, don't hand-write): for **every** route in both modes × {anonymous, student, executive,
   admin, superadmin, expired cookie, tampered cookie, cookie from the other site's mode, revoked session} assert the exact
   expected status. New route without a matrix entry = test failure.
3. **Auth:** token/cookie forgery, alg confusion, replayed TOTP, 2FA bypass by calling post-login routes directly, lockout race
   (50 parallel guesses), session fixation, logout really revokes, password change revokes others, idle timeout.
4. **CSRF:** foreign-origin POST/PUT/DELETE, missing `Origin`, `null` origin, header smuggling.
5. **Injection:** NoSQL operators, `$where`, regex DoS (long strings into any regex), prototype pollution, mass assignment,
   oversized/deeply nested JSON, wrong content-type, NUL/RTL/zero-width Unicode, CSV/formula injection in exports (`=HYPERLINK(...)` must be escaped with a leading `'`).
6. **XSS:** plant payloads in every stored field via the UI as each role, open every page in both languages and themes,
   assert 0 dialogs, 0 injected nodes, 0 CSP violations. Includes notices preview, audit log `before/after`, complaint replies, AI replies.
7. **Exposure:** `/.env`, `/.git/config`, `/server.js`, `/package.json`, encoded traversal (`%2e%2e%2f`, `..%5c`), source maps,
   directory listing, verbose errors, stack traces, hashes/2FA secrets/recovery codes in any response, timing differences between known/unknown IDs.
8. **Abuse:** flood every public endpoint, `X-Forwarded-For` spoofing vs limiter, complaint tracking-code brute force
   (must be rate limited; 10 chars from 32-symbol alphabet), AI cost exhaustion, upload bombs (decompression, huge dimensions).
9. **Infra:** production-mode run of both servers: HTTP→HTTPS, HSTS, headers snapshot, `full` mode refused, admin IP allowlist, public DB user cannot write staff collections.
10. **Fix the root cause**, add the test, re-run everything, log it. Then start the pass again.

---

## 10. Bug-Hunt Loop (run after every UI change)

For each changed screen, check every item, fix, and repeat until a full pass is clean:

- **Matrix:** light/dark × EN/BN × 1440px / 768px / 390px / 320px × Chrome + Firefox (Playwright). Screenshot each and look at them.
- Layout: no horizontal scroll, no overlapping text, no clipped Bangla glyphs, long names (60 chars) and long Bangla words wrap.
- States: loading, empty, error, offline, rate-limited, 0 items, 1 item, 500 items.
- Forms: double-submit, Enter key, paste, autofill, max length, whitespace-only input, back button after submit.
- Navigation: refresh on every view keeps state, back/forward, deep links, opening a modal via URL.
- Time logic: midnight rollover, Friday (no service?), timezone fixed to Asia/Dhaka on server **and** client, DST-free.
- Console: 0 errors, 0 warnings, 0 CSP reports, 0 failed requests.
- Accessibility: axe 0 violations, keyboard-only path, screen-reader labels.
- Performance: Lighthouse thresholds from 6.2 still met.

---

## 11. Definition of Done (whole project)

- [ ] `npm run check` green in CI with every DB test running.
- [ ] Two full Red-Team passes in a row find nothing new; `SECURITY-LOG.md` lists every finding with its test.
- [ ] Bug-Hunt matrix clean for every screen of both sites.
- [ ] Lighthouse + axe thresholds met; contrast script green.
- [ ] `LAUNCH-STEPS.md` updated: secrets rotated, two least-privilege DB users, backups + restore drill, alerts configured, 2FA enrolled for superadmin and every admin.
- [ ] `README.md`, `ARCHITECTURE.md`, `CLAUDE.md` updated (new cookie auth, 2FA, audit log, collections split, design system).

---

## 12. Owner decisions (Claude Code must ask, not guess)

1. 2FA for executives too, or only admins + superadmin? (Recommended: required for admin/superadmin, optional for executives.)
2. Keep the shared executive password, or give each executive a personal password / passkey? (Recommended: personal + 2FA; shared password is the weakest link.)
3. Display serif: Young Serif vs Gloock (show a side-by-side test page first).
4. Student session length: 10 h (now) or 30 days (fewer re-entries)? Students have no privileges, so longer is low-risk.
5. Complaint tracking codes: yes/no.
6. Re-host external route-map images (allows a strict `img-src`)?
7. Alert channel: email, Telegram bot, or both.

---

## 13. Suggested order and size

| Phase | Scope | Rough effort for Claude Code |
|---|---|---|
| 0 | Secrets, tests runnable, CI | 1 session |
| 1 | Security v2 (S1–S16) | 3–4 sessions (S1/S2 and S10/S11 are the big ones) |
| 2 | Design system + style guide | 2 sessions |
| 3 | Student site rebuild on new system | 2–3 sessions |
| 4 | Admin dashboard rebuild | 3 sessions |
| 5 | Perf / a11y / i18n / SEO | 1–2 sessions |
| Final | 2 clean Red-Team passes + Bug-Hunt matrix | 1–2 sessions |

One phase per Claude Code session works best: start each session with the kick-off prompt plus "Continue from Phase N".
