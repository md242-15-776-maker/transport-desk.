# Master plan progress (working notes for Claude Code)

Plan: `docs/MASTER-PLAN.md`. Rules from the owner for this run: security first, then design, then testing; decide
everything myself (record the choice below); DO NOT commit, DO NOT push, DO NOT deploy; the owner reviews on localhost first.
Dev/test servers must NEVER touch the real Atlas database: start them with `MONGO_URI=mongodb://127.0.0.1:1/none` (falls back to
an in-memory DB) or use `npm run preview`.

## Owner decisions (section 12) taken by Claude, with reasons
1. 2FA: required for admin + superadmin (enforced when `REQUIRE_2FA=1`, default on in production); optional for executives.
2. Executives keep the ONE shared committee password (the owner chose it explicitly in CLAUDE.md); weakest link is mitigated by
   optional 2FA, idle timeout, audit log and per-account lockout. Personal passwords can be a later switch.
3. Display serif: Young Serif (warmer and more legible at small sizes than Gloock; Gloock only reads well very large).
4. Student session: 30 days (students have no privileges; fewer re-entries).
5. Complaint tracking codes: yes.
6. Route-map images re-hosted locally (strict `img-src 'self' data:`); external image URLs are refused/ignored.
7. Alert channels: Telegram bot + generic webhook (env configured). No email (needs a mail library/SMTP).

## Status
- [x] Phase 0 safety / tests runnable / CI
- [x] Phase 1 security v2 (S1-S16) backend + docs (front-end 2FA/sessions UI comes with Phase 4; style-src tightening + Trusted Types with the UI rebuild)
- [x] Phase 2 design system (shared/tokens.css, typography.css, components.css; contrast checked by scripts/contrast.js)
- [x] Phase 3 student site (hash-routed pages: Today, My routine, Live board, Schedule, Routes, Notices, Rules, Committee, Help, Complaint with tracking code; PWA manifest + offline service worker)
- [x] Phase 4 admin site (restyled on the shared tokens, no inline styles, complaint replies + CSV, notice pin/schedule/expire; new Activity view (audit trail for admins, routine flags for all staff) and Alt+1..9 menu shortcuts; schedule version history + rollback, overview demand heatmap, CSP reports in Activity)
- [x] Phase 5 perf / a11y / i18n / SEO (webp negotiation, lazy images, meta/OG/sitemap/robots, print styles, axe clean)
- [x] Final: role-matrix red-team test, bug-hunt matrix, docs (open: rotate secrets, UptimeRobot, Lighthouse run by hand)

## Log
(newest last)
- Phase 0 done: scripts/pack.js, secret-scan.js, lint.js; tests/helpers/db.js (TEST_MONGO_URI / MONGOMS_SYSTEM_BINARY, skip locally, fail in CI); npm run check; CI, weekly ZAP, Dependabot. 106 tests green.
- Phase 1 backend so far (all tested, 130 green): S1 cookie sessions (td_s / td_a), S2 CSRF guard (Origin + X-TD-Request), S3 TOTP 2FA (enrol/verify/recovery/reset, AES-GCM secret), S4 server sessions + idle timeout + device list, S5 AuditLog (append-only, role-scoped read), S6 sanitizeFilter, S7 CSP report endpoint + img-src self (style-src tightening waits for the UI rebuild), S8 COOP/CORP/OAC, S11 StudentAccount split + public server bootstrap-free. Next: S9 device key, S12 rate store, S13 EXIF, S14 AI filter, S15 logs+alerts, S16/S10 docs + restore drill, twofa:reset script, then front-end 2FA UI.
- Phase 2/3: student site rebuilt on the Heritage tokens. Router (`public/js/router.js`), one module per page, profile dialog only for modals. Old CSS/JS files (`public/css/base.css`, `components.css`, `polish.css`, `footer.css`, `chat.css`, `public/js/nav-history.js`, `features/pages.js`, `features/quickbar.js`, `public/fonts/inter.woff2`, `spacegrotesk.woff2`) are no longer loaded and can be deleted (a safety check blocked my delete; remove them by hand).
- Complaint tracking, notice pin/schedule/expire and `style-src 'self'` added with attack tests (146 green). Checked in Edge: 10 student pages x 390/1440 px x light/dark with no console errors or sideways scroll; 11 committee views x 3 viewports, no CSP errors.
- Phase 4 finished (Activity view, schedule versions + rollback, demand heatmap, CSP reports, Alt+1..9) and a ROLE MATRIX attack test over every staff endpoint (anonymous 401, student 403, forged cookie 401, executive 403 on admin-only). 149 tests green. Edge pass: student flow, axe (no violations), Bangla, committee views as superadmin/admin/executive. Duplicate complaint text is dropped by the spam guard and the sender's code then tracks nothing (by design, noted as a known trade-off).
- Finished: Trusted Types (default sanitising policy + CSP), maintenance switch + emergency sign-out in Activity > Site controls, old CSS/JS/font files deleted. 150 tests green.
- Routine page: 'Fill it from a picture' (Gemini vision via the server, bus choices suggested, student checks and saves; nothing stored). Committee uploads accept any picture the browser can open (client-side convert + shrink). Verified in Edge and once against the real Gemini API with a sample timetable. 152 tests green.
- Final recheck: 80 student page loads (2 widths x 2 themes x EN/BN) and 144 committee view loads (3 roles x 2 widths x 2 themes), no console errors, failed requests or overflow; axe clean on both sites after fixing the heatmap's dark-mode contrast; exposure sweep clean.
- Design reverted at the owner's request: the classic student site is back (hero home, Submit routine, Dashboard, modals; Inter/Space Grotesk, green/cream and black/yellow), adapted to the new security (cookie sessions, no inline styles, Trusted Types) and keeping the new features (complaint tracking code, 'fill routine from a picture', pinned/scheduled notices, offline service worker, Bangla). The committee site keeps its working layout with the classic colours and fonts. The Heritage version is saved outside the repo in ../transport-desk-heritage-backup. 152 tests green; Edge sweep and axe clean on both sites.
- Picture scan made fast (light Gemini model first, 12 s per-model timeout: 34 s -> about 4 s) and 'npm run preview' now uses the AI_API_KEY from .env so it can be tried locally (--no-ai turns it off).
- Picture scan reads harder pictures: it now lists every class the AI sees and the code works out first start / last end per day, a stronger prompt for either table layout, larger upload (2400 px), fallback to bigger models when nothing is found, afternoon-time safeguard, and the page shows what was read per day. Scored on 6 hard test pictures (day columns, dense cells, 3-hour lab, blurry/tilted/low-res/huge photos): all correct. 153 tests green.
