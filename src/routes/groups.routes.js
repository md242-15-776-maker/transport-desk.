const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const content = require("../services/content.service");

router.get("/", asyncHandler(async (req, res) => res.json(await content.getGroups())));

router.put(
  "/",
  requireStaff,
  asyncHandler(async (req, res) => res.json({ message: "Groups updated.", groups: await content.saveGroups(req.user, req.body) }))
);

module.exports = router;
