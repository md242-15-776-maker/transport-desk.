const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const content = require("../services/content.service");

router.get("/", asyncHandler(async (req, res) => res.json(await content.getSchedule())));

router.put(
  "/",
  requireStaff,
  asyncHandler(async (req, res) => res.json({ message: "Saved successfully", schedule: await content.saveSchedule(req.body, req.user.studentId) }))
);

router.get("/versions", requireStaff, asyncHandler(async (req, res) => res.json(await content.listScheduleVersions())));
router.post(
  "/versions/:id/restore",
  requireStaff,
  asyncHandler(async (req, res) => res.json({ message: "Earlier version restored.", schedule: await content.restoreScheduleVersion(req.params.id, req.user.studentId) }))
);

module.exports = router;
