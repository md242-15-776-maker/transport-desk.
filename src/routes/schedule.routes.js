const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const content = require("../services/content.service");

router.get("/", asyncHandler(async (req, res) => res.json(await content.getSchedule())));

router.put(
  "/",
  requireStaff,
  asyncHandler(async (req, res) => res.json({ message: "Saved successfully", schedule: await content.saveSchedule(req.body) }))
);

module.exports = router;
