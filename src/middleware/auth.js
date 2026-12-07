const User = require("../models/User");
const StudentAccount = require("../models/StudentAccount");
const AppError = require("../errors/AppError");
const asyncHandler = require("./asyncHandler");
const config = require("../config");
const { STAFF_ROLES } = require("../config/constants");
const { verifyToken } = require("../lib/crypto");
const { parseCookies, cookieName } = require("../lib/cookies");
const sessions = require("../services/session.service");

/** Which website is calling: the student site or the committee site. "full" (local dev) tells them apart by a header. */
const siteKind = (req) => {
  const mode = req.app.locals.mode;
  if (mode === "admin") return "staff";
  if (mode === "public") return "student";
  return req.get("x-td-app") === "admin" ? "staff" : "student";
};

/** The signed token: from the httpOnly cookie, or (tests / ALLOW_BEARER_AUTH only) the Authorization header. */
function readToken(req, kind) {
  const cookie = parseCookies(req.headers.cookie)[cookieName(kind)];
  if (cookie) return { token: cookie, kind };
  const match = config.auth.allowBearer ? /^Bearer ([A-Za-z0-9_\-.]+)$/.exec(req.get("authorization") || "") : null;
  if (!match) return null;
  const payload = verifyToken(match[1]);
  return payload ? { token: match[1], kind: payload.k === "a" ? "staff" : "student" } : null;
}

/** Identity comes ONLY from a valid signed token whose server-side session is alive. The role is always re-read from the database. */
const authenticate = asyncHandler(async (req, res, next) => {
  const found = readToken(req, siteKind(req));
  const payload = found && verifyToken(found.token);
  if (!payload) throw AppError.unauthorized();

  const kind = found.kind;
  const session = await sessions.touch(payload, kind);
  if (!session) throw AppError.unauthorized("Session expired. Please log in again.");

  const user = kind === "staff" ? await User.findOne({ studentId: payload.sid }) : await StudentAccount.findOne({ studentId: payload.sid });
  if (!user || (kind === "staff" && (user.tokenVersion || 0) !== payload.tv)) throw AppError.unauthorized("Session expired. Please log in again.");
  if (kind === "staff" && !STAFF_ROLES.includes(user.role)) throw AppError.unauthorized("Session expired. Please log in again.");
  req.user = user;
  req.session = { kind, jtiHash: session.jtiHash };
  next();
});

const requireRole =
  (...roles) =>
  (req, res, next) =>
    req.user && roles.includes(req.user.role) ? next() : next(AppError.forbidden());

/** Use on every write route that only the committee may call. */
const requireStaff = [authenticate, requireRole(...STAFF_ROLES)];

module.exports = { authenticate, requireRole, requireStaff, siteKind };
