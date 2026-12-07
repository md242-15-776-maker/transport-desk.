const mongoose = require("mongoose");

const NoticeSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    authorName: {
      type: String,
      default: "Transport Committee",
    },
    important: {
      type: Boolean,
      default: false,
    },
    pinned: { type: Boolean, default: false },
    publishAt: { type: Date, default: null }, // hidden from students until this moment
    expiresAt: { type: Date, default: null }, // hidden from students after this moment
  },
  { timestamps: true }
);

module.exports = mongoose.model("Notice", NoticeSchema);