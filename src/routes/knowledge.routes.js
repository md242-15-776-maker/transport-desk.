const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const content = require("../services/content.service");

// Staff only, both ways: the knowledge is read by the AI on the server, students never fetch it.
router.get("/", requireStaff, asyncHandler(async (req, res) => res.json(await content.getKnowledge())));
router.put(
  "/",
  requireStaff,
  asyncHandler(async (req, res) => res.json({ message: "Knowledge updated.", knowledge: await content.saveKnowledge(req.user, req.body) }))
);

module.exports = router;
