const audit = require("../services/audit.service");
const { STAFF_ROLES } = require("../config/constants");

/**
 * One audit entry for every successful write a committee member makes (S5), taken at the end of the request, so no route can
 * forget it. Routes may add detail with `res.locals.audit = { target, before, after }`. Sign-in events are logged by the auth routes.
 */
const auditWrites = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  res.on("finish", () => {
    if (!req.user || !STAFF_ROLES.includes(req.user.role) || res.statusCode >= 400) return;
    const extra = res.locals.audit || {};
    audit.record({
      actor: req.user,
      action: `${req.method} ${req.baseUrl.replace(/^\/api(\/v1)?/, "")}${req.route && req.route.path !== "/" ? req.route.path : ""}`,
      target: extra.target !== undefined ? extra.target : Object.values(req.params || {}).join("/"),
      before: extra.before ?? null,
      after: extra.after !== undefined ? extra.after : req.body,
      status: res.statusCode,
      ip: req.ip,
      ua: req.get("user-agent"),
    });
  });
  next();
};

module.exports = { auditWrites };
