/** Two-step sign-in with an authenticator app (TOTP, RFC 6238). Throws AppError; knows nothing about HTTP. */
const crypto = require("crypto");
const User = require("../models/User");
const AppError = require("../errors/AppError");
const config = require("../config");
const { ROLES, STAFF_ROLES } = require("../config/constants");
const { signToken, verifyToken, verifyPassword, sha256 } = require("../lib/crypto");
const totp = require("../lib/totp");
const { trusted } = require("../lib/mongooseSetup");
const audit = require("./audit.service");
const sessions = require("./session.service");

const CHALLENGE_MS = 5 * 60 * 1000;
const RECOVERY_COUNT = 10;
const MAX_FAILED = config.auth.maxFailedLogins;

/** Admins and the Superadmin must use it when REQUIRE_2FA is on (default in production). Executives may choose. */
const isRequiredFor = (user) => config.auth.require2fa && [ROLES.SUPERADMIN, ROLES.ADMIN].includes(user.role);

/** What happens after a correct password: null (go on), "code" (ask for the app code) or "enroll" (must set it up first). */
const nextStep = (user) => (user.totp && user.totp.enabled ? "code" : isRequiredFor(user) ? "enroll" : null);

/** A short-lived signed note "this person passed the password step". It is NOT a session (no jti), so no route accepts it as one. */
const makeChallenge = (user) => signToken({ sid: user.studentId, tv: user.tokenVersion || 0, k: "c", exp: Date.now() + CHALLENGE_MS });

async function userFromChallenge(challenge) {
  const p = verifyToken(challenge);
  if (!p || p.k !== "c") throw AppError.unauthorized("That sign-in step expired. Start again.");
  const user = await User.findOne({ studentId: p.sid });
  if (!user || (user.tokenVersion || 0) !== p.tv || !STAFF_ROLES.includes(user.role)) throw AppError.unauthorized("That sign-in step expired. Start again.");
  if (user.lockUntil && user.lockUntil > new Date()) throw AppError.tooMany("Too many wrong attempts. Try again later.");
  return user;
}

/** Counts a wrong code atomically (parallel guesses cannot beat the lockout), shares the password lockout. */
async function failAttempt(user) {
  const r = await User.findOneAndUpdate({ studentId: user.studentId }, { $inc: { failedAttempts: 1 } }, { returnDocument: "after" });
  if (r && r.failedAttempts >= MAX_FAILED) {
    await User.updateOne({ studentId: user.studentId }, { $set: { lockUntil: new Date(Date.now() + config.auth.lockMs) } });
    audit.record({ actor: { studentId: user.studentId, role: user.role }, action: "account-locked", target: user.studentId, status: 429 });
    throw AppError.tooMany("Too many wrong attempts. Try again in 15 minute(s).");
  }
  throw AppError.unauthorized("That code is not right. Check the time on your phone and try the newest code.");
}

const normalizeRecovery = (c) => String(c).toLowerCase().replace(/[^a-z0-9]/g, "");
const hashRecovery = (c) => sha256("td-recovery|" + normalizeRecovery(c));

/** Accepts a current code (once per time step) or a recovery code (once). Returns true/false and records what was used. */
async function checkSecondFactor(user, { code, recovery }) {
  if (typeof recovery === "string" && recovery.length <= 40) {
    const h = hashRecovery(recovery);
    const used = await User.updateOne({ studentId: user.studentId, "totp.recovery": h }, { $pull: { "totp.recovery": h } });
    return used.modifiedCount === 1;
  }
  const secret = user.totp.secretEnc && totp.open(user.totp.secretEnc);
  if (!secret) return false;
  const step = totp.matchStep(secret, code);
  if (step === null) return false;
  const won = await User.updateOne({ studentId: user.studentId, "totp.lastStep": trusted({ $lt: step }) }, { $set: { "totp.lastStep": step } }); // atomic: a replayed code finds nothing
  return won.modifiedCount === 1;
}

/** Second step of sign-in for someone who already has 2FA. Returns the user when the code is right. */
async function verifySignIn({ challenge, code, recovery }) {
  const user = await userFromChallenge(challenge);
  if (!user.totp || !user.totp.enabled) throw AppError.badRequest("Two-step sign-in is not set up for this account.");
  if (!(await checkSecondFactor(user, { code, recovery }))) await failAttempt(user);
  await User.updateOne({ studentId: user.studentId }, { $set: { failedAttempts: 0, lockUntil: null } });
  return user;
}

/* ---- enrolment ---- */
async function startEnrollment(user) {
  if (user.totp && user.totp.enabled) throw AppError.badRequest("Two-step sign-in is already on.");
  const secret = totp.newSecret();
  await User.updateOne({ studentId: user.studentId }, { $set: { "totp.pendingEnc": totp.seal(secret) } });
  return { secret: secret.match(/.{1,4}/g).join(" "), uri: totp.otpauthUri(secret, `${user.studentId}`) };
}

function newRecoveryCodes() {
  const plain = Array.from({ length: RECOVERY_COUNT }, () => {
    const raw = crypto.randomBytes(5).toString("hex");
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
  return { plain, hashes: plain.map(hashRecovery) };
}

async function confirmEnrollment(user, code) {
  const pending = user.totp && user.totp.pendingEnc && totp.open(user.totp.pendingEnc);
  if (!pending) throw AppError.badRequest("Start the setup again.");
  const step = totp.matchStep(pending, code);
  if (step === null) await failAttempt(user);
  const { plain, hashes } = newRecoveryCodes();
  await User.updateOne(
    { studentId: user.studentId },
    { $set: { "totp.enabled": true, "totp.secretEnc": totp.seal(pending), "totp.pendingEnc": null, "totp.lastStep": step, "totp.recovery": hashes, "totp.enrolledAt": new Date(), failedAttempts: 0, lockUntil: null } }
  );
  return plain;
}

async function status(user) {
  const u = await User.findOne({ studentId: user.studentId }).lean();
  return { enabled: !!(u.totp && u.totp.enabled), required: isRequiredFor(user), recoveryLeft: (u.totp && u.totp.recovery ? u.totp.recovery.length : 0) };
}

/** Turn it off yourself (only when it is optional for your role). Needs your password AND a current code. */
async function disable(user, { password, code }) {
  if (isRequiredFor(user)) throw AppError.forbidden("Two-step sign-in is required for your role.");
  const fresh = await User.findOne({ studentId: user.studentId });
  if (!fresh.totp || !fresh.totp.enabled) return;
  const expected = fresh.role === ROLES.EXECUTIVE ? (await require("../models/Setting").findOne().lean() || {}).committeePasswordHash : fresh.passwordHash;
  if (!(typeof password === "string" && password.length <= 128 && (await verifyPassword(password, expected)))) throw AppError.forbidden("Your password is incorrect.");
  if (!(await checkSecondFactor(fresh, { code }))) throw AppError.forbidden("That code is not right.");
  await User.updateOne({ studentId: user.studentId }, { $set: { "totp.enabled": false, "totp.secretEnc": null, "totp.pendingEnc": null, "totp.recovery": [], "totp.lastStep": 0 } });
}

async function regenerateRecovery(user, code) {
  const fresh = await User.findOne({ studentId: user.studentId });
  if (!fresh.totp || !fresh.totp.enabled) throw AppError.badRequest("Turn on two-step sign-in first.");
  if (!(await checkSecondFactor(fresh, { code }))) throw AppError.forbidden("That code is not right.");
  const { plain, hashes } = newRecoveryCodes();
  await User.updateOne({ studentId: user.studentId }, { $set: { "totp.recovery": hashes } });
  return plain;
}

/** Lost phone: the Superadmin resets anyone's 2FA; an Admin resets an Executive's. The person enrols again at next sign-in. */
async function resetFor(actor, targetStudentId) {
  const target = await User.findOne({ studentId: String(targetStudentId || "").trim() });
  if (!target || !STAFF_ROLES.includes(target.role)) throw AppError.notFound("Committee member not found.");
  const mayReset = actor.role === ROLES.SUPERADMIN || (actor.role === ROLES.ADMIN && target.role === ROLES.EXECUTIVE);
  if (!mayReset) throw AppError.forbidden("You cannot reset that person's two-step sign-in.");
  await User.updateOne({ studentId: target.studentId }, { $set: { "totp.enabled": false, "totp.secretEnc": null, "totp.pendingEnc": null, "totp.recovery": [], "totp.lastStep": 0 }, $inc: { tokenVersion: 1 } });
  await sessions.revokeAll("staff", target.studentId);
}

module.exports = { nextStep, makeChallenge, userFromChallenge, verifySignIn, startEnrollment, confirmEnrollment, status, disable, regenerateRecovery, resetFor, isRequiredFor, checkSecondFactor };
