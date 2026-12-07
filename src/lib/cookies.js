/** Tiny cookie helpers (no dependency). Cookies are httpOnly + SameSite=Strict; `__Host-` + Secure in production. */
const config = require("../config");

function parseCookies(header) {
  const out = {};
  if (typeof header !== "string" || header.length > 4096) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const name = part.slice(0, i).trim();
    if (!(name in out)) out[name] = part.slice(i + 1).trim(); // first one wins
  }
  return out;
}

const deviceCookieName = () => (config.isProd ? "__Host-" : "") + "td_rk";
const cookieName = (kind) => (config.isProd ? "__Host-" : "") + (kind === "staff" ? "td_a" : "td_s");

function setCookie(res, name, value, { maxAgeMs, httpOnly = true } = {}) {
  const parts = [`${name}=${value}`, "Path=/", "SameSite=Strict"];
  if (httpOnly) parts.push("HttpOnly");
  if (config.isProd) parts.push("Secure");
  if (maxAgeMs !== undefined) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAgeMs / 1000))}`);
  res.append("Set-Cookie", parts.join("; "));
}

const clearCookie = (res, name) => setCookie(res, name, "", { maxAgeMs: 0 });

module.exports = { parseCookies, cookieName, deviceCookieName, setCookie, clearCookie };
