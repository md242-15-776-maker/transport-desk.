const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { routineLimiter } = require("../middleware/rateLimiters");
const routines = require("../services/routine.service");

router.post(
  "/routine",
  routineLimiter,
  asyncHandler(async (req, res) => {
    await routines.submitRoutine(req.body || {});
    res.json({ message: "Routine successfully recorded!" }); // never echo the stored record back
  })
);

router.get("/demand", asyncHandler(async (req, res) => res.json(await routines.getDemand(req.query))));

module.exports = router;
