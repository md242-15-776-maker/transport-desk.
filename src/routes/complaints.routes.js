const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const { complaintLimiter, trackLimiter } = require("../middleware/rateLimiters");
const complaints = require("../services/complaint.service");

// Anonymous and public, so it is rate limited and has a honeypot (see the service).
router.post(
  "/",
  complaintLimiter,
  asyncHandler(async (req, res) => {
    const { code } = await complaints.submitComplaint(req.body || {});
    res.status(201).json({ message: "Thank you. Your complaint was sent anonymously.", code });
  })
);

// Public: the sender checks the answer with the tracking code. Rate limited; returns status and reply only.
router.get("/status/:code", trackLimiter, asyncHandler(async (req, res) => res.json(await complaints.statusByCode(req.params.code))));

router.get("/", requireStaff, asyncHandler(async (req, res) => res.json(await complaints.listComplaints())));

router.patch(
  "/:id/resolve",
  requireStaff,
  asyncHandler(async (req, res) => res.json(await complaints.setResolved(req.params.id, req.body && req.body.resolved)))
);

router.patch(
  "/:id/reply",
  requireStaff,
  asyncHandler(async (req, res) => res.json(await complaints.setReply(req.params.id, req.body || {})))
);

router.delete(
  "/:id",
  requireStaff,
  asyncHandler(async (req, res) => {
    await complaints.deleteComplaint(req.params.id);
    res.json({ message: "Deleted." });
  })
);

module.exports = router;
