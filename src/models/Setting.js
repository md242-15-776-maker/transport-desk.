const mongoose = require("mongoose");

// One document of site-wide secrets/settings. The committee shares ONE password (Admins and Executives sign in with their
// own ID + this password). Only the hash is stored; the Superadmin keeps a separate password of their own.
const SettingSchema = new mongoose.Schema(
  {
    committeePasswordHash: { type: String, default: null },
    committeePasswordUpdatedBy: { type: String, default: "" },
    maintenance: { type: Boolean, default: false }, // students can read but not submit while this is on
    maintenanceMessage: { type: String, default: "", maxlength: 200 },
  },
  { timestamps: true }
);

SettingSchema.set("toJSON", {
  transform(doc, ret) {
    delete ret.committeePasswordHash;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Setting", SettingSchema);
