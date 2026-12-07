const mongoose = require("mongoose");

// One snapshot per schedule save, so the committee can see recent versions and roll back. Only the newest few are kept.
const ScheduleVersionSchema = new mongoose.Schema(
  {
    regions: { type: Array, default: [] },
    savedBy: { type: String, default: "" },
    note: { type: String, default: "" },
  },
  { timestamps: { createdAt: "at", updatedAt: false } }
);

module.exports = mongoose.model("ScheduleVersion", ScheduleVersionSchema);
