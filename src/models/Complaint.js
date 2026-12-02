const mongoose = require("mongoose");
const { COMPLAINT_CATEGORIES } = require("../config/constants");

// Anonymous complaint box: no author, no IP stored.
const ComplaintSchema = new mongoose.Schema(
  {
    category: { type: String, enum: COMPLAINT_CATEGORIES, default: "other" },
    message: { type: String, required: true, maxlength: 2000 },
    resolved: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Complaint", ComplaintSchema);
