const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { authenticate, requireRole } = require("../middleware/auth");
const { loginLimiter } = require("../middleware/rateLimiters");
const { STAFF_ROLES, ROLES } = require("../config/constants");
const auth = require("../services/auth.service");
const sessions = require("../services/session.service");
const audit = require("../services/audit.service");
const twofa = require("../services/twofa.service");
const config = require("../config");
const { setCookie, clearCookie, cookieName } = require("../lib/cookies");

/** Opens a session for a verified sign-in and puts it in an httpOnly cookie. The token is never in the JSON (except in tests). */
async function startSession(req, res, { account, kind }) {
  const s = await sessions.create(account, kind, { ip: req.ip, ua: req.get("user-agent") });
  setCookie(res, cookieName(kind), s.token, { maxAgeMs: s.maxAgeMs });
  return config.auth.allowBearer ? { token: s.token } : {};
}

// Sign in. Students: ID + name. Committee: ID + password (on the separate admin site; see auth.service).
router.post(
  "/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const result = await auth.login(req.body || {}, req.app.locals.mode);
    if (result.twoFactor) return res.json({ twoFactor: result.twoFactor, challenge: result.challenge, message: result.twoFactor === "enroll" ? "Set up two-step sign-in to continue." : "Enter the code from your authenticator app." });
    const extra = await startSession(req, res, result);
    if (result.kind === "staff") audit.record({ actor: result.account, action: "sign-in", target: result.account.studentId, ip: req.ip, ua: req.get("user-agent") });
    res.status(result.created ? 201 : 200).json({ message: result.message, user: result.user, ...extra });
  })
);

/* ---- two-step sign-in (staff). The first three take the short-lived challenge from the password step. ---- */
const finish = async (req, res, user) => {
  const result = auth.completeTwoFactor(user);
  const extra = await startSession(req, res, result);
  audit.record({ actor: user, action: "sign-in", target: user.studentId, ip: req.ip, ua: req.get("user-agent") });
  res.json({ message: result.message, user: result.user, ...extra });
};
const body = (req) => req.body || {};
router.post("/2fa/verify", loginLimiter, asyncHandler(async (req, res) => finish(req, res, await twofa.verifySignIn(body(req)))));
router.post("/2fa/enroll", loginLimiter, asyncHandler(async (req, res) => res.json(await twofa.startEnrollment(await twofa.userFromChallenge(body(req).challenge)))));
router.post(
  "/2fa/confirm",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const user = await twofa.userFromChallenge(body(req).challenge);
    const recoveryCodes = await twofa.confirmEnrollment(user, body(req).code);
    const result = auth.completeTwoFactor(await require("../models/User").findOne({ studentId: user.studentId }));
    const extra = await startSession(req, res, result);
    audit.record({ actor: user, action: "2fa-enabled", target: user.studentId, ip: req.ip, ua: req.get("user-agent") });
    res.json({ message: "Two-step sign-in is on.", user: result.user, recoveryCodes, ...extra });
  })
);

// Managing your own two-step sign-in once signed in (Executives may turn it on; Admins and the Superadmin cannot turn it off).
router.get("/2fa", authenticate, requireRole(...STAFF_ROLES), asyncHandler(async (req, res) => res.json(await twofa.status(req.user))));
router.post("/2fa/setup", authenticate, requireRole(...STAFF_ROLES), asyncHandler(async (req, res) => res.json(await twofa.startEnrollment(req.user))));
router.post(
  "/2fa/enable",
  authenticate,
  requireRole(...STAFF_ROLES),
  loginLimiter,
  asyncHandler(async (req, res) => res.json({ message: "Two-step sign-in is on.", recoveryCodes: await twofa.confirmEnrollment(req.user, body(req).code) }))
);
router.post(
  "/2fa/disable",
  authenticate,
  requireRole(...STAFF_ROLES),
  loginLimiter,
  asyncHandler(async (req, res) => {
    await twofa.disable(req.user, body(req));
    res.json({ message: "Two-step sign-in is off." });
  })
);
router.post(
  "/2fa/recovery-codes",
  authenticate,
  requireRole(...STAFF_ROLES),
  loginLimiter,
  asyncHandler(async (req, res) => res.json({ recoveryCodes: await twofa.regenerateRecovery(req.user, body(req).code) }))
);
// Lost phone: the Superadmin (anyone) or an Admin (Executives) clears someone's two-step sign-in; they set it up again at next sign-in.
router.post(
  "/2fa/reset",
  authenticate,
  requireRole(ROLES.SUPERADMIN, ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    await twofa.resetFor(req.user, body(req).targetStudentId);
    res.json({ message: "Two-step sign-in was reset. They set it up again the next time they sign in." });
  })
);

router.get("/committee", asyncHandler(async (req, res) => res.json(await auth.committee())));
router.get("/me", authenticate, (req, res) => res.json({ user: auth.publicUser(req.user) }));

router.post(
  "/logout",
  authenticate,
  asyncHandler(async (req, res) => {
    await auth.logout(req.session);
    clearCookie(res, cookieName(req.session.kind));
    res.json({ message: "Logged out." });
  })
);

// This person's signed-in devices (own sessions only), and "sign out everywhere else".
router.get(
  "/sessions",
  authenticate,
  asyncHandler(async (req, res) => res.json(await sessions.list(req.session.kind, req.user.studentId, req.session.jtiHash)))
);
router.delete(
  "/sessions",
  authenticate,
  asyncHandler(async (req, res) => {
    await sessions.revokeOthers(req.session.kind, req.user.studentId, req.session.jtiHash);
    res.json({ message: "Signed out everywhere else." });
  })
);
router.delete(
  "/sessions/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const gone = await sessions.revokeById(req.session.kind, req.user.studentId, req.params.id);
    res.status(gone ? 200 : 404).json(gone ? { message: "Signed out." } : { error: "Session not found." });
  })
);

router.post(
  "/change-password",
  authenticate,
  requireRole(ROLES.SUPERADMIN, ROLES.ADMIN), // an Admin's or the Superadmin's own password; Executives use the shared committee password
  loginLimiter,
  asyncHandler(async (req, res) => {
    const result = await auth.changePassword(req.user, req.body || {});
    const extra = await startSession(req, res, result);
    res.json({ message: "Password changed.", ...extra });
  })
);

// The ONE password the Executives share. Admins and the Superadmin only.
router.post(
  "/committee-password",
  authenticate,
  requireRole(ROLES.SUPERADMIN, ROLES.ADMIN),
  loginLimiter,
  asyncHandler(async (req, res) => {
    await auth.changeCommitteePassword(req.user, req.body || {});
    res.json({ message: "Committee password changed. Every Executive was signed out." });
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
