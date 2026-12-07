// Monthly restore drill (S16). Restore your Atlas backup into a SCRATCH cluster/database first (Atlas > Backup > Restore),
// then check that the copy is complete:   npm run restore:drill -- "mongodb+srv://...scratch..."
// Read-only: it never writes to the database it checks.
const mongoose = require("mongoose");

const MUST_HAVE = ["users", "notices", "schedules", "rules"];
(async () => {
  const uri = process.argv[2];
  if (!uri || !/^mongodb(\+srv)?:\/\//.test(uri)) {
    console.error('Usage: npm run restore:drill -- "<connection string of the restored scratch database>"');
    process.exit(1);
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  const db = mongoose.connection.db;
  const names = (await db.listCollections().toArray()).map((c) => c.name);
  let bad = 0;
  console.log(`Database "${db.databaseName}" has ${names.length} collections:`);
  for (const n of names.sort()) console.log(`  ${n.padEnd(22)} ${await db.collection(n).estimatedDocumentCount()}`);
  const check = (ok, text) => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${text}`);
    if (!ok) bad++;
  };
  for (const n of MUST_HAVE) check(names.includes(n), `collection "${n}" exists`);
  check((await db.collection("users").countDocuments({ role: "superadmin" })) === 1, "exactly one superadmin account");
  check((await db.collection("users").countDocuments({ role: { $in: ["admin", "executive"] } })) >= 1, "committee members are present");
  check((await db.collection("users").countDocuments({ passwordHash: null, role: { $in: ["superadmin", "admin"] } })) === 0, "every admin has a password hash");
  check(!!(await db.collection("settings").findOne({ committeePasswordHash: { $type: "string" } })), "the committee password is stored");
  console.log(bad ? `\n${bad} check(s) FAILED: do not rely on this backup until fixed.` : "\nRestore drill passed. Write the date in your launch notes.");
  await mongoose.disconnect();
  process.exit(bad ? 1 : 0);
})().catch((e) => {
  console.error("Drill failed:", e.message);
  process.exit(1);
});
