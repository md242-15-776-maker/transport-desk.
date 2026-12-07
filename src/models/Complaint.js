const mongoose = require("mongoose");
const { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } = require("../config/constants");

// Anonymous complaint box: no author, no IP stored. The tracking code is kept only as a hash,
// so a database leak cannot be used to read other people's replies.
const ComplaintSchema = new mongoose.Schema(
  {
    category: { type: String, enum: COMPLAINT_CATEGORIES, default: "other" },
    message: { type: String, required: true, maxlength: 2000 },
    resolved: { type: Boolean, default: false },
    codeHash: { type: String, index: { unique: true, sparse: true } },
    status: { type: String, enum: COMPLAINT_STATUSES, default: "Open" },
    reply: { type: String, maxlength: 1000, default: "" },
    repliedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model("Complaint", ComplaintSchema);
