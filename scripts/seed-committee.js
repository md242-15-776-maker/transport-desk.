/**
 * Add the committee from scripts/committee-roster.json (git-ignored: real names and phone numbers).
 *
 *   npm run committee:seed                          dry run on a throw-away in-memory database: checks every row, changes nothing real
 *   npm run committee:seed -- --confirm             writes to the database in MONGO_URI (run it yourself against Atlas)
 *   ... --admin-password=id                         Admins get their own Student ID as a TEMPORARY password (they must change it in My account)
 *   ... --admin-password=random   (default)         Admins get a strong random password, printed once
 *
 * Goes through the same service as the committee console (appointStaff / updateProfile), so every rule applies:
 * only the Superadmin appoints Admins, the Superadmin is never touched, Executives get no personal password (they share the committee password).
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).split("=")[1];
const apply = flag("confirm");
const passwordMode = option("admin-password", "random");
if (!["id", "random"].includes(passwordMode)) throw new Error("--admin-password must be 'id' or 'random'");

async function main() {
  if (!apply) {
    // dry run: a private, temporary database and throw-away secrets, so nothing real can be touched
    process.env.SUPERADMIN_PASSWORD = process.env.SUPERADMIN_PASSWORD || "dry-run-superadmin-pass";
    process.env.SESSION_SECRET = process.env.SESSION_SECRET || "dry-run-secret-dry-run-secret-dry-run-1234";
    const { MongoMemoryServer } = require("mongodb-memory-server");
    const memory = await MongoMemoryServer.create();
    await mongoose.connect(memory.getUri());
    console.log("DRY RUN on a temporary in-memory database. Nothing real is changed. Add --confirm to write to MONGO_URI.\n");
  } else {
    const config = require("../src/config");
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
    console.log("Connected to the database in MONGO_URI. Writing for real.\n");
  }

  const auth = require("../src/services/auth.service");
  const User = require("../src/models/User");
  const { ROLES } = require("../src/config/constants");
  await auth.ensureSuperadmin();
  await auth.ensureCommitteePassword();
  const superadmin = await User.findOne({ role: ROLES.SUPERADMIN });
  if (!superadmin) throw new Error("No Superadmin account found.");

  const file = path.join(__dirname, "committee-roster.json");
  if (!fs.existsSync(file)) throw new Error("scripts/committee-roster.json not found. Copy committee-roster.example.json and fill it in.");
  const { people } = JSON.parse(fs.readFileSync(file, "utf8"));

  const rows = [];
  for (const p of people) {
    try {
      let password;
      if (p.role === "admin") password = passwordMode === "id" ? p.id : crypto.randomBytes(9).toString("base64url");
      await auth.appointStaff(superadmin, { targetStudentId: p.id, targetName: p.name, targetRole: p.role, initialPassword: password });
      const note = [];
      const profile = { targetStudentId: p.id, designation: p.title || "" };
      try {
        await auth.updateProfile(superadmin, { ...profile, whatsapp: p.whatsapp || "" });
      } catch (err) {
        await auth.updateProfile(superadmin, profile); // keep the person, skip only the bad number
        note.push(`WhatsApp "${p.whatsapp}" was not valid, left empty`);
      }
      rows.push({ id: p.id, name: p.name, role: p.role, title: p.title || "(Executive)", password: p.role === "admin" ? (passwordMode === "id" ? "= their Student ID (temporary)" : password) : "committee password", note: note.join("; ") });
    } catch (err) {
      rows.push({ id: p.id, name: p.name, role: p.role, title: "", password: "", note: "FAILED: " + err.message });
    }
  }
  console.table(rows);
  const failed = rows.filter((r) => r.note.startsWith("FAILED")).length;
  console.log(failed ? `${failed} row(s) failed.` : `${rows.length} people processed.`);
  if (!apply) console.log("\nPublic committee list as students would see it:\n", (await auth.committee()).map((m) => `${m.group.padEnd(9)} ${m.title.padEnd(12)} ${m.name}`).join("\n "));
  await mongoose.disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
