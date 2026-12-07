const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff, requireRole } = require("../middleware/auth");
const { ROLES } = require("../config/constants");
const audit = require("../services/audit.service");
const { dashboardStats, demandHeatmap } = require("../services/stats.service");

// Committee dashboard numbers. Not on the public allowlist, so the student server answers 404.
router.get("/stats", requireStaff, asyncHandler(async (req, res) => res.json(await dashboardStats())));

router.get("/heatmap", requireStaff, asyncHandler(async (req, res) => res.json(await demandHeatmap())));

// The audit trail (read only; nothing can change or delete an entry). Executives have no access.
router.get(
  "/audit",
  requireStaff,
  requireRole(ROLES.SUPERADMIN, ROLES.ADMIN),
  asyncHandler(async (req, res) => res.json(await audit.list(req.user, req.query)))
);

// Recent browser-reported CSP violations (a spike means something on a page is being blocked, or an attack).
router.get(
  "/csp-reports",
  requireStaff,
  requireRole(ROLES.SUPERADMIN, ROLES.ADMIN),
  asyncHandler(async (req, res) => res.json(await require("../models/CspReport").find().sort({ at: -1 }).limit(100).lean()))
);

// Routines saved from a device that did not hold the ID's key (S9): the committee can restore the previous version.
const routines = require("../services/routine.service");
const AppError = require("../errors/AppError");
const { isId } = require("../lib/validate");
const idParam = (req) => {
  if (!isId(req.params.studentId)) throw AppError.badRequest("Invalid Student ID.");
  return req.params.studentId.trim();
};
router.get("/routine-flags", requireStaff, asyncHandler(async (req, res) => res.json(await routines.flagged())));
router.post("/routine-flags/:studentId/restore", requireStaff, asyncHandler(async (req, res) => {
  await routines.restorePrevious(idParam(req));
  res.json({ message: "The previous routine was restored." });
}));
router.post("/routine-flags/:studentId/dismiss", requireStaff, asyncHandler(async (req, res) => {
  await routines.dismissFlag(idParam(req));
  res.json({ message: "Flag dismissed." });
}));

// Site controls. Maintenance: admins and the superadmin. Emergency sign-out: the superadmin only.
const maintenance = require("../lib/maintenance");
const sessions = require("../services/session.service");
router.get("/maintenance", requireStaff, requireRole(ROLES.SUPERADMIN, ROLES.ADMIN), asyncHandler(async (req, res) => res.json(await maintenance.get())));
router.put(
  "/maintenance",
  requireStaff,
  requireRole(ROLES.SUPERADMIN, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    if (!req.body || typeof req.body.on !== "boolean") throw AppError.badRequest("Say whether maintenance is on or off.");
    if (req.body.message !== undefined && typeof req.body.message !== "string") throw AppError.badRequest("The message must be text.");
    res.json(await maintenance.set(req.body.on, req.body.message));
  })
);
router.post(
  "/emergency-signout",
  requireStaff,
  requireRole(ROLES.SUPERADMIN),
  asyncHandler(async (req, res) => {
    const r = await sessions.revokeAllStaffExcept(req.session.jtiHash);
    res.json({ message: "Every other committee session was ended.", ended: r.deletedCount });
  })
);

module.exports = router;
