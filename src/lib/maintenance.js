/** The maintenance switch: while on, the student site answers every submit with a friendly 503 (reading still works). Cached for a few seconds. */
const Setting = require("../models/Setting");

const CACHE_MS = 5000;
const DEFAULT_MESSAGE = "The site is being updated. You can still read everything; please try sending again in a little while.";
let cache = { at: 0, value: { on: false, message: "" } };

async function get() {
  if (Date.now() - cache.at < CACHE_MS) return cache.value;
  const s = await Setting.findOne({}, "maintenance maintenanceMessage").lean();
  cache = { at: Date.now(), value: { on: !!(s && s.maintenance), message: (s && s.maintenanceMessage) || "" } };
  return cache.value;
}

async function set(on, message = "") {
  const msg = typeof message === "string" ? message.trim().slice(0, 200) : "";
  await Setting.findOneAndUpdate({}, { $set: { maintenance: on === true, maintenanceMessage: msg } }, { upsert: true });
  cache = { at: Date.now(), value: { on: on === true, message: msg } };
  return cache.value;
}

/** Only for the student site (public mode): blocks writes that students make. Staff live on the other server. */
const maintenanceGate = async (req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  if (/^\/(auth\/(login|logout)|csp-report)\/?$/.test(req.path)) return next(); // signing in/out and security reports keep working
  try {
    const m = await get();
    if (!m.on) return next();
    res.set("Retry-After", "300");
    return res.status(503).json({ error: m.message || DEFAULT_MESSAGE, maintenance: true });
  } catch {
    return next(); // never take the site down because the setting could not be read
  }
};

module.exports = { get, set, maintenanceGate, DEFAULT_MESSAGE };
