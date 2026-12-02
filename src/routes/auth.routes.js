const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { authenticate, requireRole } = require("../middleware/auth");
const { loginLimiter } = require("../middleware/rateLimiters");
const { STAFF_ROLES, ROLES } = require("../config/constants");
const auth = require("../services/auth.service");

// Sign in. Students: ID + name. Committee: ID + password (on the separate admin site; see auth.service).
router.post(
  "/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const { created, ...result } = await auth.login(req.body || {}, req.app.locals.mode);
    res.status(created ? 201 : 200).json(result);
  })
);

router.get("/committee", asyncHandler(async (req, res) => res.json(await auth.committee())));
router.get("/me", authenticate, (req, res) => res.json({ user: auth.publicUser(req.user) }));

router.post(
  "/logout",
  authenticate,
  asyncHandler(async (req, res) => {
    await auth.logout(req.user);
    res.json({ message: "Logged out." });
  })
);

router.post(
  "/change-password",
  authenticate,
  requireRole(ROLES.SUPERADMIN, ROLES.ADMIN), // an Admin's or the Superadmin's own password; Executives use the shared committee password
  loginLimiter,
  asyncHandler(async (req, res) => {
    const token = await auth.changePassword(req.user, req.body || {});
    res.json({ message: "Password changed.", token });
  })
);

// The ONE password the Executives share. Admins and the Superadmin only.
router.post(
  "/committee-password",
  authenticate,
  requireRole(ROLES.SUPERADMIN, ROLES.ADMIN),
  loginLimiter,
  asyncHandler(async (req, res) => {
    const token = await auth.changeCommitteePassword(req.user, req.body || {});
    res.json({ message: "Committee password changed. Every Executive was signed out.", token });
  })
);

router.post(
  "/assign-role",
  authenticate,
  requireRole(ROLES.SUPERADMIN, ROLES.ADMIN),
  asyncHandler(async (req, res) => res.json(await auth.appointStaff(req.user, req.body || {})))
);

router.patch(
  "/profile",
  authenticate,
  requireRole(...STAFF_ROLES),
  asyncHandler(async (req, res) => res.json(await auth.updateProfile(req.user, req.body || {})))
);

// Any staff may call this; the service decides who can remove whom (an Executive can only leave).
router.delete(
  "/remove-user",
  authenticate,
  requireRole(...STAFF_ROLES),
  asyncHandler(async (req, res) => res.json({ message: await auth.removeStaff(req.user, (req.body || {}).targetStudentId) }))
);

// Admins and the Superadmin see the whole team. An Executive only needs their own record (Executives share one password,
// so other members' IDs are not handed out).
router.get(
  "/users",
  authenticate,
  requireRole(...STAFF_ROLES),
  asyncHandler(async (req, res) => {
    const all = await auth.listStaff();
    // Executives see only themselves. Admins see the team without the Superadmin (ID and account stay private). The Superadmin sees everyone.
    const visible = { [ROLES.EXECUTIVE]: (u) => u.studentId === req.user.studentId, [ROLES.ADMIN]: (u) => u.role !== ROLES.SUPERADMIN }[req.user.role];
    res.json(visible ? all.filter(visible) : all);
  })
);

// Read-only view for every staff member (Executives included): who is on the team. No IDs, no changes possible.
router.get(
  "/team",
  authenticate,
  requireRole(...STAFF_ROLES),
  asyncHandler(async (req, res) => res.json(await auth.teamView()))
);

module.exports = router;
