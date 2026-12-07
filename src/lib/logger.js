/** Structured one-line JSON logs (S15). No names, IDs or raw IPs: addresses are hashed with a daily salt. Silent in tests. */
const config = require("../config");
const { hashIp } = require("./privacy");

function log(level, event, fields = {}) {
  if (config.nodeEnv === "test") return;
  const { ip, ...rest } = fields;
  const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...(ip ? { ip: hashIp(ip) } : {}), ...rest });
  (level === "error" ? console.error : console.log)(line);
}

/** Express middleware: one line per API request (method, path without query, status, milliseconds). */
const requestLog = (req, res, next) => {
  const start = process.hrtime.bigint();
  res.on("finish", () => log(res.statusCode >= 500 ? "error" : "info", "request", { method: req.method, path: req.path.slice(0, 80), status: res.statusCode, ms: Number((process.hrtime.bigint() - start) / 1000000n), ip: req.ip }));
  next();
};

module.exports = { log, requestLog };
