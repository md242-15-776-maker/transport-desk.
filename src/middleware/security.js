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
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", "data:"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        ...(config.isProd ? { upgradeInsecureRequests: [] } : {}),
      },
    },
    crossOriginEmbedderPolicy: false, // route map images come from third-party hosts
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    strictTransportSecurity: config.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
  });

const permissionsPolicy = (req, res, next) => {
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  next();
};

/** Same-origin only unless ALLOWED_ORIGINS is set. */
const corsForApi = () => (config.allowedOrigins.length ? cors({ origin: config.allowedOrigins }) : (req, res, next) => next());

const noStore = (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
};

module.exports = { httpsRedirect, adminOnly, securityHeaders, permissionsPolicy, corsForApi, noStore };
