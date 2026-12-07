/** Server-side sessions: create, check (with idle timeout for staff), list and revoke. Knows nothing about HTTP cookies. */
const crypto = require("crypto");
const config = require("../config");
const { trusted } = require("../lib/mongooseSetup");
const { StudentSession, StaffSession } = require("../models/Session");
const { signToken, sha256 } = require("../lib/crypto");
const { hashIp, cleanUa } = require("../lib/privacy");

const MODEL = { student: StudentSession, staff: StaffSession };
const KIND_CODE = { student: "s", staff: "a" };
const TOUCH_EVERY_MS = 60 * 1000; // write "last seen" at most once a minute per session

const lifetime = (kind) => (kind === "staff" ? config.auth.staffAbsoluteMs : config.auth.studentTtlMs);

/** Starts a session. Returns the signed cookie value and how long it lives. */
async function create(user, kind, { ip, ua } = {}) {
  const jti = crypto.randomBytes(24).toString("base64url");
  const ttl = lifetime(kind);
  const expiresAt = new Date(Date.now() + ttl);
  await MODEL[kind].create({ jtiHash: sha256(jti), studentId: user.studentId, expiresAt, ua: cleanUa(ua), ipHash: hashIp(ip) });
  const token = signToken({ sid: user.studentId, tv: user.tokenVersion || 0, jti, k: KIND_CODE[kind], exp: expiresAt.getTime() });
  return { token, maxAgeMs: ttl, jtiHash: sha256(jti) };
}

/** True when the token's session exists, has not been revoked, and (staff) was active within the idle window. Refreshes "last seen". */
async function touch(payload, kind) {
  if (typeof payload.jti !== "string" || payload.k !== KIND_CODE[kind]) return null;
  const rec = await MODEL[kind].findOne({ jtiHash: sha256(payload.jti) });
  if (!rec || rec.studentId !== payload.sid || rec.expiresAt <= new Date()) return null;
  const idle = Date.now() - rec.lastSeenAt.getTime();
  if (kind === "staff" && idle > config.auth.staffIdleMs) {
    await rec.deleteOne();
    return null;
  }
  if (idle > TOUCH_EVERY_MS) await MODEL[kind].updateOne({ _id: rec._id }, { $set: { lastSeenAt: new Date() } });
  return rec;
}

const revokeOneHash = (kind, jtiHash) => MODEL[kind].deleteOne({ jtiHash });
const revokeAll = (kind, studentId) => MODEL[kind].deleteMany({ studentId });
const revokeOthers = (kind, studentId, keepJtiHash) => MODEL[kind].deleteMany({ studentId, jtiHash: trusted({ $ne: keepJtiHash }) });

/** Emergency: end every committee session except the caller's own. */
const revokeAllStaffExcept = (keepJtiHash) => StaffSession.deleteMany({ jtiHash: trusted({ $ne: keepJtiHash }) });

/** Active sessions of one person; `id` is a short public handle, never the secret. */
async function list(kind, studentId, currentJtiHash) {
  const rows = await MODEL[kind].find({ studentId, expiresAt: trusted({ $gt: new Date() }) }).sort({ lastSeenAt: -1 }).lean();
  return rows.map((r) => ({ id: r.jtiHash.slice(0, 16), current: r.jtiHash === currentJtiHash, device: r.ua, createdAt: r.createdAt, lastSeenAt: r.lastSeenAt }));
}

async function revokeById(kind, studentId, id) {
  if (typeof id !== "string" || !/^[0-9a-f]{16}$/.test(id)) return 0;
  const r = await MODEL[kind].deleteOne({ studentId, jtiHash: trusted({ $regex: "^" + id }) });
  return r.deletedCount;
}

module.exports = { create, touch, revokeOneHash, revokeAll, revokeOthers, revokeAllStaffExcept, list, revokeById, lifetime };
