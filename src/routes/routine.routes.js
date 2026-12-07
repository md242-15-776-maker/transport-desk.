const express = require("express");
const router = express.Router();
const asyncHandler = require("../middleware/asyncHandler");
const { routineLimiter, scanLimiter } = require("../middleware/rateLimiters");
const routines = require("../services/routine.service");
const scan = require("../services/routineScan.service");
const { parseCookies, setCookie, deviceCookieName } = require("../lib/cookies");

router.post(
  "/routine",
  routineLimiter,
  asyncHandler(async (req, res) => {
    const { newKey } = await routines.submitRoutine(req.body || {}, parseCookies(req.headers.cookie)[deviceCookieName()]);
    if (newKey) setCookie(res, deviceCookieName(), newKey, { maxAgeMs: 400 * 24 * 3600 * 1000 }); // this phone now owns the ID: zero extra steps for the student
    res.json({ message: "Routine successfully recorded!" }); // never echo the stored record back
  })
);

// Public, no password: the picture is sent as the request body, read by the AI, answered with suggested bus choices, never stored.
router.post(
  "/routine/scan",
  scanLimiter,
  express.raw({ type: ["image/png", "image/jpeg", "image/webp", "image/gif"], limit: scan.MAX_BYTES }),
  asyncHandler(async (req, res) => res.json(await scan.scanRoutineImage(req.body, req.ip)))
);

router.get("/demand", asyncHandler(async (req, res) => res.json(await routines.getDemand(req.query))));

module.exports = router;
