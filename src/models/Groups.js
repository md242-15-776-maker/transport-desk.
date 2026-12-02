const mongoose = require("mongoose");

// Community chat groups students can join (Messenger links). One document, edited by the committee.
const GroupItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 60 },
    description: { type: String, default: "", maxlength: 160 },
    url: { type: String, required: true, maxlength: 600 },
    // Typed in by the committee (Messenger offers no way to read it automatically). membersAsOf is set by the server when the number changes.
    members: { type: Number, default: null, min: 0, max: 10000000 },
    membersAsOf: { type: Date, default: null },
  },
  { _id: false }
);

const GroupsSchema = new mongoose.Schema(
  {
    groups: { type: [GroupItemSchema], default: [] },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Groups", GroupsSchema);
