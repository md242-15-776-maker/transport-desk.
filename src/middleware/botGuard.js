/**
 * Cheap, invisible bot defence (students never see it: no captcha, no extra step).
 * Real browsers always send a normal User-Agent. Scripts and scrapers often send none, or announce their library.
 * Anything that changes data (POST / PUT / PATCH / DELETE) from such a client is refused. Reading stays open.
 * This is only the first, easy filter: rate limits, daily ceilings, a honeypot and validation do the real work, and
 * a determined attacker can fake a User-Agent, which is why none of this relies on it alone.
 */
const AppError = require("../errors/AppError");

const SCRIPT_CLIENTS = /^(curl|wget|python-requests|python-urllib|python-httpx|aiohttp|httpx|go-http-client|java\/|libwww|scrapy|okhttp|axios|node-fetch|got |apache-httpclient|php|ruby|perl|powershell)/i;

const botGuard = (req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  const agent = String(req.get("user-agent") || "").trim();
  if (!agent || SCRIPT_CLIENTS.test(agent)) return next(AppError.forbidden("Automated requests are not allowed. Please use the website."));
  return next();
};

module.exports = { botGuard, SCRIPT_CLIENTS };
