const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const { questionLimiter } = require("../middleware/rateLimiters");
const questions = require("../services/question.service");

// Public (students, no password): rate limited and validated in the service.
router.post(
  "/",
  questionLimiter,
  asyncHandler(async (req, res) => {
    await questions.askQuestion(req.body || {});
    res.status(201).json({ message: "Saved. The committee will answer soon." });
  })
);
// POST (not GET) so the ID and name never appear in a URL or a log.
router.post("/mine", asyncHandler(async (req, res) => res.json(await questions.myQuestions(req.body || {}))));

// Committee only.
router.get("/", requireStaff, asyncHandler(async (req, res) => res.json(await questions.listQuestions())));
router.patch(
  "/:id/answer",
  requireStaff,
  asyncHandler(async (req, res) => res.json(await questions.answerQuestion(req.user, req.params.id, req.body && req.body.answer)))
);
router.delete(
  "/:id",
  requireStaff,
  asyncHandler(async (req, res) => {
    await questions.deleteQuestion(req.params.id);
    res.json({ message: "Deleted." });
  })
);

module.exports = router;
