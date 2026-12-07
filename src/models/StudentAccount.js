const mongoose = require("mongoose");

/**
 * A student's account: ID + name, no password, no privileges (S11). Staff live in a separate collection (User),
 * so the public server never needs write access to staff records.
 */
const StudentAccountSchema = new mongoose.Schema(
  {
    studentId: { type: String, required: true, unique: true, index: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    role: { type: String, enum: ["student"], default: "student", immutable: true },
  },
  { timestamps: true, collection: "studentaccounts" }
);

module.exports = mongoose.model("StudentAccount", StudentAccountSchema);
