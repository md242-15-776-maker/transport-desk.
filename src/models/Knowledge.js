const mongoose = require("mongoose");

/** The AI helper's "brain": question + official answer pairs written by the committee. Staff only, never served to students directly. */
const KnowledgeSchema = new mongoose.Schema(
  {
    items: { type: [{ _id: false, question: { type: String, default: "" }, answer: { type: String, default: "" } }], default: [] },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Knowledge", KnowledgeSchema);
