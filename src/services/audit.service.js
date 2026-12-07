/** Writes and reads the audit trail. Never throws into a request: a failed log write is reported, not fatal. */
const AuditLog = require("../models/AuditLog");
const { ROLES } = require("../config/constants");
const { hashIp, cleanUa } = require("../lib/privacy");
const { trusted } = require("../lib/mongooseSetup");

const SECRET_KEYS = /pass|token|secret|code|hash|key|otp/i;

/** Copies a value for the log: secrets removed, long text cut, depth and size capped. */
function redact(value, depth = 0) {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === "string") return value.length > 200 ? value.slice(0, 200) + "…" : value;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (depth >= 3) return "[…]";
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 30)) {
      if (k.startsWith("$") || k === "__proto__") continue;
      out[k.slice(0, 60)] = SECRET_KEYS.test(k) ? "[hidden]" : redact(v, depth + 1);
    }
    return out;
  }
  return String(value).slice(0, 60);
}

async function record({ actor, action, target = "", before = null, after = null, status = 200, ip, ua }) {
  try {
    await AuditLog.create({
      actorId: actor.studentId, actorRole: actor.role, action: String(action).slice(0, 120), target: String(target).slice(0, 200),
      before: redact(before), after: redact(after), status, ipHash: hashIp(ip), ua: cleanUa(ua),
    });
  } catch (err) {
    console.error("[audit] could not write an entry:", err.message);
  }
}

/** Who sees what: the Superadmin sees everything; an Admin sees their own and the Executives'; Executives see nothing. */
async function list(viewer, { page = 1, limit = 50, actor } = {}) {
  const filter = {};
  if (viewer.role === ROLES.ADMIN) {
    const User = require("../models/User");
    const execs = (await User.find({ role: ROLES.EXECUTIVE }, "studentId").lean()).map((u) => u.studentId);
    filter.actorId = trusted({ $in: [viewer.studentId, ...execs] });
  }
  if (typeof actor === "string" && /^[A-Za-z0-9_-]{2,24}$/.test(actor)) filter.actorId = viewer.role === ROLES.ADMIN && filter.actorId ? filter.actorId : actor;
  const size = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);
  const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * size;
  const [rows, total] = await Promise.all([AuditLog.find(filter).sort({ at: -1 }).skip(skip).limit(size).lean(), AuditLog.countDocuments(filter)]);
  return { total, page: Math.floor(skip / size) + 1, items: rows.map(({ _id, ...r }) => ({ id: String(_id), ...r })) };
}

module.exports = { record, list, redact };
