/**
 * Builds the Express app. Pure construction: no listening, no database (so tests can use it freely).
 *
 * Modes:
 *   public : student site. Read-only data + routine/complaint submit + student login. No staff endpoints exist.
 *   admin  : committee site (separate process / port / URL). Staff login + every management endpoint.
 *   full   : everything in one process. Local development only (refused in production).
 */
const fs = require("fs");
const path = require("path");
const express = require("express");
const compression = require("compression");
require("./lib/mongooseSetup");
const config = require("./config");
const security = require("./middleware/security");
const { errorHandler } = require("./middleware/errorHandler");
const { buildApiRouter } = require("./routes");

const ROOT = path.join(__dirname, "..");
const MODES = ["public", "admin", "full"];

function createApp({ mode = config.appMode } = {}) {
  if (!MODES.includes(mode)) throw new Error("Invalid APP_MODE: " + mode);
  if (mode === "full" && config.isProd) throw new Error("APP_MODE=full is for local development only. Use public + admin in production.");

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1); // Render sits behind one proxy: needed for real client IPs and https detection
  app.locals.mode = mode;

  if (mode === "admin") app.use(security.adminOnly);
  if (config.isProd) app.use(security.httpsRedirect);
  app.use(security.securityHeaders(), security.permissionsPolicy, compression());
  app.use("/api", require("./lib/logger").requestLog);
  app.use("/api", security.corsForApi());
  app.use("/api", security.csrfGuard);
  app.use(express.json({ limit: "100kb", type: ["application/json", "application/csp-report", "application/reports+json"] }));

  // ----- API (versioned; /api is kept as an alias of /api/v1) -----
  const api = buildApiRouter(mode);
  app.use("/api/v1", api);
  app.use("/api", api);

  // For uptime monitors: 200 only while the database connection is up, 503 otherwise. Reveals nothing else.
  app.get("/health", (req, res) => {
    const up = require("mongoose").connection.readyState === 1;
    if (!up) require("./lib/alerts").notify("db-down", "the database connection is down");
    res.status(up ? 200 : 503).json({ status: up ? "ok" : "down" });
  });

  // ----- two different websites: students get public/, the committee gets admin/ -----
  const pub = path.join(ROOT, "public");
  const adm = path.join(ROOT, "admin");
  const shared = path.join(ROOT, "shared");
  const staticOptions = {
    dotfiles: "ignore",
    index: false,
    maxAge: config.isProd ? "1h" : 0,
    // code and pages are always re-checked (cheap ETag), so a deploy never leaves browsers running old scripts
    setHeaders: (res, file) => {
      if (/.(js|css|html)$/i.test(file)) res.setHeader("Cache-Control", "no-cache");
    },
  };

  // Smaller pictures for browsers that can show WebP: a request for /img/x.png is answered with img/x.webp when that file exists.
  app.use("/img", (req, res, next) => {
    if (req.method !== "GET" || !/^\/[\w-]+\.png$/.test(req.path) || !/image\/webp/.test(req.headers.accept || "")) return next();
    const file = path.join(pub, "img", req.path.slice(1).replace(/\.png$/, ".webp"));
    res.vary("Accept");
    fs.access(file, (err) => (err ? next() : res.type("image/webp").set("Cache-Control", config.isProd ? "public, max-age=3600" : "no-cache").sendFile(file)));
  });

  app.use("/shared", express.static(shared, staticOptions)); // front-end modules used by both sites
  if (mode === "admin") {
    app.use(express.static(adm, staticOptions));
    app.use("/img", express.static(path.join(pub, "img"), staticOptions)); // route map previews
    app.use("/fonts", express.static(path.join(pub, "fonts"), { ...staticOptions, maxAge: config.isProd ? "30d" : 0, immutable: config.isProd }));
    app.get("/robots.txt", (req, res) => res.type("text/plain").send("User-agent: *\nDisallow: /\n")); // the committee site is never indexed
    app.get("/{*path}", (req, res) => res.sendFile(path.join(adm, "index.html")));
  } else {
    if (mode === "full") {
      // Relative asset links need the trailing slash. Compare the raw URL: Express treats /admin and /admin/ as one route.
      app.use("/admin", (req, res, next) => (req.originalUrl.split("?")[0] === "/admin" ? res.redirect(301, "/admin/") : next()));
      app.use("/admin", express.static(adm, { ...staticOptions, index: "index.html" }));
    }
    // The student page, with the site's real address filled into the link-preview tags. In production the address comes from
    // PUBLIC_HOST (never from the request, so a forged Host header cannot put another site's address into the page).
    const indexHtml = fs.readFileSync(path.join(pub, "index.html"), "utf8");
    const origin = (req) => {
      const host = config.publicHost || (config.isProd ? "" : req.get("host") || "");
      return /^[a-z0-9.-]+(:\d{1,5})?$/i.test(host) ? `${config.isProd ? "https" : req.protocol}://${host}` : "";
    };
    const renderIndex = (req, res) => res.type("html").set("Cache-Control", "no-cache").send(indexHtml.split("__ORIGIN__").join(origin(req)));
    app.get("/robots.txt", (req, res) => res.type("text/plain").send(`User-agent: *\nAllow: /\n${origin(req) ? `Sitemap: ${origin(req)}/sitemap.xml\n` : ""}`));
    app.get("/sitemap.xml", (req, res) =>
      res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin(req)}/</loc><changefreq>daily</changefreq></url></urlset>\n`)
    );
    app.get(["/", "/index.html"], renderIndex);
    app.use(express.static(pub, staticOptions));
    app.get("/{*path}", renderIndex);
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
