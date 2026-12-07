const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const content = require("../services/content.service");

router.get("/", asyncHandler(async (req, res) => res.json(await content.listNotices())));

// Staff only: includes scheduled and expired notices (students only ever get GET /).
router.get("/all", requireStaff, asyncHandler(async (req, res) => res.json(await content.listAllNotices())));

router.patch(
  "/:id/pin",
  requireStaff,
  asyncHandler(async (req, res) => res.json(await content.pinNotice(req.params.id, req.body && req.body.pinned)))
);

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
