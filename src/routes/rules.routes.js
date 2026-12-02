const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const content = require("../services/content.service");

router.get("/", asyncHandler(async (req, res) => res.json(await content.getRules())));

router.put(
  "/",
  requireStaff,
  asyncHandler(async (req, res) => res.json({ message: "Rules updated.", rules: await content.saveRules(req.user, req.body) }))
);

module.exports = router;
