const helmet = require("helmet");
const cors = require("cors");
const config = require("../config");

/** Force HTTPS in production. Never reflects an attacker-controlled Host header. */
const httpsRedirect = (req, res, next) => {
  if (req.path === "/health" || req.secure) return next();
  const host = config.publicHost || req.get("host") || "";
  if (!/^[a-z0-9.-]+(:[0-9]{1,5})?$/i.test(host)) return res.status(400).end();
  return res.redirect(308, `https://${host}${req.originalUrl}`);
};

/** Optional IP allowlist for the admin site: everyone else sees a plain 404. Also keeps it out of search engines. */
const adminOnly = (req, res, next) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  const allow = config.adminAllowedIps;
  if (allow.length && !allow.includes(req.ip) && req.path !== "/health") return res.status(404).end();
  next();
};

/** Helmet with a strict CSP: scripts only from our own origin (no inline scripts, ever). */
const securityHeaders = () =>
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        scriptSrcAttr: ["'none'"],
        styleSrc: ["'self'"], // no inline styles anywhere: colours are set through the style object, never as markup
        fontSrc: ["'self'", "data:"],
        imgSrc: ["'self'", "data:"], // pictures are re-hosted on this site; no outside image hosts
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        requireTrustedTypesFor: ["'script'"], // every innerHTML goes through the sanitising policy in shared/trusted.js
        trustedTypes: ["default", "td-parse"],
        reportUri: ["/api/v1/csp-report"],
        ...(config.isProd ? { upgradeInsecureRequests: [] } : {}),
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: "same-origin" },
    crossOriginResourcePolicy: { policy: "same-origin" },
    originAgentCluster: true,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    strictTransportSecurity: config.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
  });

const permissionsPolicy = (req, res, next) => {
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  next();
};

/** Same-origin only unless ALLOWED_ORIGINS is set. */
const corsForApi = () => (config.allowedOrigins.length ? cors({ origin: config.allowedOrigins }) : (req, res, next) => next());

/**
 * CSRF guard (S2). Cookies are SameSite=Strict already; this adds two independent checks on every request that changes data:
 *  1. Origin (or Referer) must be this very site (or one listed in ALLOWED_ORIGINS), and
 *  2. the custom header X-TD-Request: 1 must be present (a cross-site page cannot add it without a CORS preflight we never grant).
 * The CSP report endpoint is exempt: browsers send those reports themselves.
 */
const CSRF_EXEMPT = new Set(["/csp-report", "/v1/csp-report"]);
const csrfGuard = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) || CSRF_EXEMPT.has(req.path)) return next();
  const sent = req.get("origin") || req.get("referer") || "";
  let origin = "";
  try {
    origin = sent ? new URL(sent).origin : "";
  } catch {
    origin = "";
  }
  const host = req.get("host") || "";
  const sameSite = origin && new URL(origin).host === host;
  const allowed = sameSite || config.allowedOrigins.includes(origin);
  if (!allowed || req.get("x-td-request") !== "1") return res.status(403).json({ error: "Request blocked. Reload the page and try again." });
  next();
};

const noStore = (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
};

module.exports = { httpsRedirect, adminOnly, securityHeaders, permissionsPolicy, corsForApi, csrfGuard, noStore };
