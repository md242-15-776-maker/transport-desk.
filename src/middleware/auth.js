const User = require("../models/User");
const AppError = require("../errors/AppError");
const asyncHandler = require("./asyncHandler");
const { STAFF_ROLES } = require("../config/constants");
const { verifyToken } = require("../lib/crypto");

/** Identity comes ONLY from a valid signed token. The role is always re-read from the database. */
const authenticate = asyncHandler(async (req, res, next) => {
  const match = /^Bearer ([A-Za-z0-9_\-.]+)$/.exec(req.get("authorization") || "");
  const payload = match ? verifyToken(match[1]) : null;
  if (!payload) throw AppError.unauthorized();

  const user = await User.findOne({ studentId: payload.sid });
  if (!user || (user.tokenVersion || 0) !== payload.tv) throw AppError.unauthorized("Session expired. Please log in again.");
  req.user = user;
  next();
});

const requireRole =
  (...roles) =>
  (req, res, next) =>
    req.user && roles.includes(req.user.role) ? next() : next(AppError.forbidden());

/** Use on every write route that only the committee may call. */
const requireStaff = [authenticate, requireRole(...STAFF_ROLES)];

module.exports = { authenticate, requireRole, requireStaff };
