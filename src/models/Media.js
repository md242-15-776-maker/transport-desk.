const mongoose = require("mongoose");

// Images uploaded from a device (route maps, ...). Stored in the database so they survive restarts and redeploys
// (the hosting disk is temporary). Only png / jpeg / gif / webp are accepted; the type is checked from the bytes.
const MediaSchema = new mongoose.Schema(
  {
    data: { type: Buffer, required: true },
    contentType: { type: String, required: true, enum: ["image/png", "image/jpeg", "image/gif", "image/webp"] },
    size: { type: Number, required: true },
    uploadedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Media", MediaSchema);
