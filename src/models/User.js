const mongoose = require("mongoose");
const { ROLES } = require("../config/constants");

const UserSchema = new mongoose.Schema(
  {
    studentId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.STUDENT,
    },
    isPermanentSuperAdmin: {
      type: Boolean,
      default: false,
    },
    // Optional public committee profile (only ever shown for staff).
    designation: { type: String, default: "", maxlength: 40 }, // e.g. President, Advisor, G.S
    whatsapp: { type: String, default: "", maxlength: 300 },
    instagram: { type: String, default: "", maxlength: 300 },
    facebook: { type: String, default: "", maxlength: 300 },
    photo: { type: String, default: "", maxlength: 24 }, // id of an uploaded image (Media), never a free-form URL
    // Staff accounts are protected by a password (scrypt hash). Students have none.
    passwordHash: { type: String, default: null },
    // Bumped on password/role changes so older session tokens stop working.
    tokenVersion: { type: Number, default: 0 },
    failedAttempts: { type: Number, default: 0 },
    // Two-step sign-in (TOTP). The secret is stored encrypted; recovery codes only as hashes. Never serialised.
    totp: {
      enabled: { type: Boolean, default: false },
      secretEnc: { type: String, default: null },
      pendingEnc: { type: String, default: null }, // secret shown during enrolment, not active until a code is confirmed
      lastStep: { type: Number, default: 0 }, // replay protection: a time step can be used once
      recovery: { type: [String], default: [] },
      enrolledAt: { type: Date, default: null },
    },
    lockUntil: { type: Date, default: null },
  },
  {
    timestamps: true,
    // Defense in depth: secrets can never be serialised into a response, whatever the query selected.
    toJSON: {
      transform(doc, ret) {
        delete ret.passwordHash;
        delete ret.tokenVersion;
        delete ret.failedAttempts;
        delete ret.lockUntil;
        delete ret.totp;
        delete ret.__v;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model("User", UserSchema);
