const express = require("express");
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const media = require("../services/media.service");

const router = express.Router();

// Upload: staff only. The browser sends the file itself as the request body (no extra library needed).
router.post(
  "/",
  requireStaff,
  express.raw({ type: ["image/png", "image/jpeg", "image/gif", "image/webp"], limit: media.MAX_BYTES }),
  asyncHandler(async (req, res) => res.status(201).json(await media.saveImage(req.user, req.body)))
);

// Public read (students see the pictures). Served as a harmless, sandboxed, never-sniffed image.
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { data, contentType } = await media.getImage(req.params.id);
    res.set({
      "Content-Type": contentType,
      "Content-Length": data.length,
      "Cache-Control": "public, max-age=31536000, immutable", // an upload never changes; a new upload gets a new id
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": "inline",
    });
    res.end(data);
  })
);

module.exports = router;
