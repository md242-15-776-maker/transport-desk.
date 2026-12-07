// Break-glass: clears someone's two-step sign-in when the phone is lost AND no Superadmin can sign in.
//   npm run twofa:reset -- 096
// Needs database access (MONGO_URI), so only the person who runs the server can do it. All their sessions end.
require("../src/lib/mongooseSetup");
const mongoose = require("mongoose");
const config = require("../src/config");
const User = require("../src/models/User");
const { StaffSession } = require("../src/models/Session");

(async () => {
  const id = (process.argv[2] || "").trim();
  if (!/^[A-Za-z0-9_-]{2,24}$/.test(id)) {
    console.error("Usage: npm run twofa:reset -- <student id>");
    process.exit(1);
  }
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
  const r = await User.updateOne({ studentId: id }, { $set: { "totp.enabled": false, "totp.secretEnc": null, "totp.pendingEnc": null, "totp.recovery": [], "totp.lastStep": 0 }, $inc: { tokenVersion: 1 } });
  await StaffSession.deleteMany({ studentId: id });
  console.log(r.matchedCount ? `Two-step sign-in cleared for ${id}. They set it up again at the next sign-in.` : `No staff account with ID ${id}.`);
  await mongoose.disconnect();
})().catch((e) => {
  console.error("Failed:", e.message);
  process.exit(1);
});
