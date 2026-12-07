const mongoose = require("mongoose");

/**
 * Append-only record of what committee members did (S5). There is NO update or delete route anywhere, and the model itself
 * refuses every kind of change after insert. Records disappear only through the 400-day TTL index.
 */
const AuditLogSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now, index: { expires: 400 * 24 * 3600 } },
    actorId: { type: String, required: true, index: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, maxlength: 120 },
    target: { type: String, default: "", maxlength: 200 },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    status: { type: Number, default: 200 },
    ipHash: { type: String, default: "", maxlength: 32 },
    ua: { type: String, default: "", maxlength: 160 },
  },
  { versionKey: false, strict: true }
);

const refuse = function () {
  throw new Error("The audit log is append-only.");
};
for (const op of ["updateOne", "updateMany", "findOneAndUpdate", "findOneAndReplace", "replaceOne", "deleteOne", "deleteMany", "findOneAndDelete"]) AuditLogSchema.pre(op, refuse);
AuditLogSchema.pre("save", function () {
  if (!this.isNew) refuse();
});

module.exports = mongoose.model("AuditLog", AuditLogSchema);
