const mongoose = require("mongoose");

/**
 * Server-side session records (S4). The cookie carries a signed token with a random `jti`; only a SHA-256 of it is stored,
 * so a database leak cannot be replayed. Students and staff are kept in separate collections (least privilege, S10/S11).
 * MongoDB deletes expired records by itself (TTL index on expiresAt).
 */
const SessionSchema = new mongoose.Schema(
  {
    jtiHash: { type: String, required: true, unique: true },
    studentId: { type: String, required: true, index: true },
    createdAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    ua: { type: String, default: "", maxlength: 160 },
    ipHash: { type: String, default: "", maxlength: 32 },
  },
  { versionKey: false }
);

module.exports = {
  StudentSession: mongoose.model("StudentSession", SessionSchema, "studentsessions"),
  StaffSession: mongoose.model("StaffSession", SessionSchema, "staffsessions"),
};
