const mongoose = require("mongoose");

const RulesSchema = new mongoose.Schema(
  {
    title: { type: String, default: "Rules & Guidelines" },
    subtitle: { type: String, default: "" },
    rulesList: { type: [String], default: [] },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Rules", RulesSchema);
