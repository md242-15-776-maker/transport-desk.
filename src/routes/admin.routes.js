const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const { dashboardStats } = require("../services/stats.service");

// Committee dashboard numbers. Not on the public allowlist, so the student server answers 404.
router.get("/stats", requireStaff, asyncHandler(async (req, res) => res.json(await dashboardStats())));

module.exports = router;
