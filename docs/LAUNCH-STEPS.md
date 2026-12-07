# Launch steps (things only the owner can do)

Do them in this order. Nothing here needs code changes, except that the code must be committed and pushed so Render can build it (nothing has been committed yet).

## 1. Rotate the Atlas database password (5 min)
An older version of the code had the connection string hard-coded, so treat the old password as leaked.
1. Atlas > Database Access > edit your database user > Edit Password > generate a new one.
2. Copy the new connection string (Connect > Drivers).
3. Render > each service > Environment > replace `MONGO_URI` with the new string. Save (Render redeploys).
4. Check `/health` on the site returns `{"status":"ok"}`.
5. Local `.env`: update `MONGO_URI` too. `.env` must never be committed.

## 2. Turn on Atlas backups
- Atlas > your cluster > Backup. The free M0 tier has no automatic backups: use Database Tools `mongodump` on a schedule (for example weekly: `mongodump --uri "<MONGO_URI>" --out backup-YYYY-MM-DD`), or upgrade to M10+ and enable Cloud Backup.
- Keep dumps outside the repository.

## 3. The two Render services
Two Web Services from the same repository (build command `npm install` for both). Environment settings, set in the Render dashboard (never in the code):

| Setting | Student site (`npm start`) | Committee site (`npm run admin`) |
|---|---|---|
| `NODE_ENV` | `production` | `production` |
| `MONGO_URI` | your Atlas address | the SAME Atlas address |
| `SESSION_SECRET` | 32+ random characters. **Required: the server refuses to start without it** | the SAME value |
| `SUPERADMIN_PASSWORD` | your password for ID 096 | the same |
| `COMMITTEE_PASSWORD` | the shared Executive password (used once to create it; change it later in My account) | the same |
| `SUPERADMIN_NAME` | your name (optional) | the same |
| `PUBLIC_HOST` | the student site's host, e.g. `transport-desk.onrender.com` | the committee site's host |
| `AI_PROVIDER` | optional: `gemini` (default, free tier, key from aistudio.google.com), `groq` (free tier, console.groq.com) or `deepseek` (paid, cheap) | not needed |
| `AI_API_KEY` | optional: that provider's key. Turns on the AI helper in the student chat. Empty = AI off | not needed |
| `AI_DAILY_LIMIT` | optional: most AI answers per day for the whole site (default 3000) | not needed |
| `ADMIN_URL` | the committee site's full address (shown to staff who sign in on the wrong site) | not needed |
| `ADMIN_ALLOWED_IPS` | not used | optional, recommended: only these IPs can even see the committee site (others get 404) |

Make a `SESSION_SECRET`: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Check each site afterwards: `https://<site>/health` shows `{"status":"ok"}`.

Never set `APP_MODE=full` in production (the server refuses it).

## 4. First sign-in
- Sign in on the committee site with ID `096` and `SUPERADMIN_PASSWORD`.
- My account: change the seeded name "Superadmin" to your own name.
- Appoint admins (set each one a personal password) and executives (they use the shared committee password).

### Adding the whole committee at once
`scripts/committee-roster.json` holds the people (git-ignored, it has real names and phone numbers; see `committee-roster.example.json`). Website Admins are the Advisor, President and G.S; everyone else is an Executive. The committee title ("Advisor", "Admin Panel", ...) is separate from the website role.
1. Check it first: `npm run committee:seed` (dry run on a throw-away database, changes nothing).
2. Write it: set `MONGO_URI` to Atlas in your shell, then `npm run committee:seed -- --confirm` (Admins get random passwords, printed once) or add `--admin-password=id` to use each Admin's Student ID as a temporary password (anyone who knows an ID could then sign in as that Admin until they change it: change them right away in My account).
3. The Superadmin (096) is never touched and is never listed: the owner is not a committee member, so the student site and the Team page do not show 096.

### Loading the Fall 2026 timetable
The schedule text lives in `src/config/defaults.js`, but that only seeds an EMPTY database. To replace what is already saved: `npm run schedule:apply` (dry run), then `npm run schedule:apply -- --confirm` with `MONGO_URI` set. Or edit it on the committee site (Schedule page).

## 5. Free hosting without sleeping
Render's free plan sleeps a service after about 15 minutes without visitors (first visit then takes 30-60 s), and gives about **750 instance-hours per month for the whole account**. One always-awake service uses about 744 of them, so two always-awake services do NOT fit.
- **Student site: keep awake.** Add a free UptimeRobot (or similar) HTTP monitor on `https://<student-site>/health`, interval 5 minutes. This doubles as the uptime alert (503 means the database is unreachable).
- **Committee site: let it sleep.** Do not ping it. Staff wait up to a minute on their first visit; this keeps the account inside the 750 hours.
- Need both always on or faster? Use a paid Render instance (about $7 a month each) or your own server (for example Oracle Cloud's Always Free VM; you maintain it yourself). Check current free-tier terms before relying on them: providers change them.

## 6. A `.com` address
A `.com` is never free (about $10-15 a year). Free alternative: the `yourname.onrender.com` address. DIU students can check the GitHub Student Developer Pack, which has offered a free domain for a year (often not a `.com`).
1. Buy the domain (Namecheap, Cloudflare Registrar, Porkbun).
2. Render > student service > Settings > Custom Domains > add it, then create the DNS records Render shows. HTTPS is automatic. It can take a few hours.
3. Set `PUBLIC_HOST` on the student service to the new host (link previews and the sitemap use it).
4. Optional: give the committee site a subdomain such as `admin.yourname.com` the same way, and set `ADMIN_URL` to it.
No code changes are needed.

## 7. Bots and online attacks (no captcha for students)
Built in (nothing to set up): per-IP rate limits, a daily ceiling and a per-IP daily cap on the AI helper, script clients (curl, python, ...) refused on every write, identical complaints stored once, ceilings on stored complaints and routines, slow-connection (slowloris) timeouts, strict security headers, and no secret ever reaches a browser.
Recommended, free, and invisible to students: put the site behind **Cloudflare** (free plan) once you have a domain: turn on *Bot Fight Mode* and *Under Attack mode* if you are ever flooded, and optionally *Turnstile* (a captcha-free check) later. Cloudflare also hides the Render address from attackers.
Rotate any secret that ever appeared in git history (the old Atlas database password) and keep `npm audit` at 0.

## 8. Optional
- Cloudflare in front of the domain (free DNS, HTTPS, caching, DDoS protection).
- Sentry error tracking (create a project, give the DSN to Claude to wire in).

## 9. Security v2 setup (do this before you go live with the new version)
**Two-step sign-in (Admins and Superadmin).** It turns on by itself in production. The first time each of you signs in on the committee site you are shown a setup key: type it into an authenticator app (Google Authenticator, Microsoft Authenticator, Aegis), enter the 6-digit code, and **save the 10 recovery codes** somewhere safe (they are shown once). Lost phone? The Superadmin resets an Admin from the console; if the Superadmin loses theirs, run `npm run twofa:reset -- 096` on your own computer (it needs `MONGO_URI`).
Set `TOTP_ENC_KEY` (32+ random characters) on BOTH services. Local testing: `REQUIRE_2FA=0` (the default outside production).

**Two Atlas database users (least privilege).** In Atlas > Database Access create:
- `td_admin`: role *Read and write to any database* (or `readWrite` on `transport-desk`). Used by the **committee** service in `MONGO_URI`.
- `td_public`: *Custom role* on `transport-desk`: `find` on all collections, plus `insert`, `update`, `remove` ONLY on `studentaccounts`, `studentsessions`, `students`, `complaints`, `cspreports`, `ratelimits`. Used by the **student** service in `MONGO_URI`.
Start the committee service first on a brand-new database (it creates the indexes and the owner account). The student service never creates accounts, indexes or staff data, so even a full break-in on it cannot touch staff records.
If you scale a service to several copies, set `RATE_STORE=mongo` on it.

**Backups.** Atlas > Backup: turn on *Continuous Cloud Backup* (paid tiers) or at least scheduled snapshots. **Once a month do a restore drill:** restore the latest snapshot into a scratch cluster, then run `npm run restore:drill -- "<scratch connection string>"`. It must print "Restore drill passed". Write the date down.

**Alerts on your phone (optional, free).** Telegram: talk to @BotFather, create a bot, copy the token into `ALERT_TELEGRAM_TOKEN`; send your bot a message, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` to read your chat id for `ALERT_TELEGRAM_CHAT`. Or set `ALERT_WEBHOOK_URL` (Discord/Slack/ntfy). You are told about lockout bursts, any server error, CSP spikes, the AI limit and the database going down, at most once per 10 minutes per kind.

**Before every release:** `npm run check` (lint, tests, `npm audit`, secret scan) and `npm run pack` for a zip that is safe to share (it never contains `.env`).
