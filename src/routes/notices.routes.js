const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const content = require("../services/content.service");

router.get("/", asyncHandler(async (req, res) => res.json(await content.listNotices())));

router.post(
  "/",
  requireStaff,
  asyncHandler(async (req, res) => {
    const notice = await content.createNotice(req.user, req.body);
    res.status(201).json({ message: "Notice posted successfully!", notice });
  })
);

router.delete(
  "/:id",
  requireStaff,
  asyncHandler(async (req, res) => {
    await content.deleteNotice(req.params.id);
    res.json({ message: "Notice deleted." });
  })
);

module.exports = router;
