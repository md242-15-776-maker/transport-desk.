const router = require("express").Router();
const rateLimit = require("express-rate-limit");
const CspReport = require("../models/CspReport");

const limiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: false, legacyHeaders: false, message: { error: "Too many reports." } });

/** Drops query strings and fragments (they can hold personal data) and caps the length. */
const cleanUri = (v) => {
  if (typeof v !== "string") return "";
  return v.split(/[?#]/)[0].replace(/[\u0000-\u001f]/g, "").slice(0, 200);
};
const word = (v, n) => (typeof v === "string" ? v.replace(/[^\w\- ']/g, "").slice(0, n) : "");

/**
 * Browsers POST CSP violation reports here by themselves (no cookies, no custom header), so this is a deliberate public write:
 * rate limited, tiny body, fields whitelisted and cut, nothing echoed back, always 204.
 */
router.post("/", limiter, async (req, res) => {
  const b = req.body || {};
  const r = b["csp-report"] && typeof b["csp-report"] === "object" ? b["csp-report"] : b; // legacy report-uri shape, or flat
  try {
    await CspReport.create({
      page: cleanUri(r["document-uri"] || r.documentURL),
      directive: word(r["effective-directive"] || r.effectiveDirective || r["violated-directive"], 80),
      blocked: cleanUri(r["blocked-uri"] || r.blockedURL) || word(r["blocked-uri"] || r.blockedURL, 40),
      source: cleanUri(r["source-file"] || r.sourceFile),
      line: Number.isFinite(Number(r["line-number"] ?? r.lineNumber)) ? Number(r["line-number"] ?? r.lineNumber) : undefined,
      disposition: word(r.disposition, 12),
    });
  } catch {
    /* a report that cannot be stored is not worth an error */
  }
  require("../lib/alerts").count("csp", { threshold: 40, windowMs: 10 * 60 * 1000, message: "many browser security (CSP) reports" });
  res.status(204).end();
});

module.exports = router;
