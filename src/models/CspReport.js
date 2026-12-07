const mongoose = require("mongoose");

/** The last 500 browser-reported CSP violations (S7). A capped collection: old ones fall off by themselves. */
const CspReportSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    page: { type: String, maxlength: 200 },
    directive: { type: String, maxlength: 80 },
    blocked: { type: String, maxlength: 200 },
    source: { type: String, maxlength: 200 },
    line: { type: Number },
    disposition: { type: String, maxlength: 12 },
  },
  { versionKey: false, capped: { size: 512 * 1024, max: 500 }, collection: "cspreports" }
);

module.exports = mongoose.model("CspReport", CspReportSchema);
