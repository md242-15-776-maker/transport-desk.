const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { aiLimiter } = require("../middleware/rateLimiters");
const ai = require("../services/ai.service");

// Public (students, no password, nothing identifying is stored or sent): rate limited, validated in the service.
router.post(
  "/",
  aiLimiter,
  asyncHandler(async (req, res) => res.json(await ai.askAi(req.body || {}, req.ip)))
);

module.exports = router;
