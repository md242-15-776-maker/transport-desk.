// Look at the whole site on your own computer, with throw-away data. Touches nothing real (own in-memory database).
//   npm run preview            student site http://localhost:5000   committee site http://localhost:5000/admin/
//   npm run preview -- --2fa   same, but with two-step sign-in required (like production)
//   npm run preview -- --no-ai same, but with the AI features switched off
process.env.NODE_ENV = process.env.NODE_ENV === "production" ? "development" : process.env.NODE_ENV || "development";
process.env.APP_MODE = "full";
process.env.SESSION_SECRET = "preview-secret-preview-secret-preview-secret-1234";
process.env.SUPERADMIN_PASSWORD = "Local-Admin-2026";
process.env.COMMITTEE_PASSWORD = "Local-Committee-2026";
process.env.REQUIRE_2FA = process.argv.includes("--2fa") ? "1" : "0";
// The AI helper and the "fill my routine from a picture" feature use the AI_API_KEY from your .env (so you can try them here).
// Add --no-ai to switch them off, or if there is no key they simply say they are not turned on.
if (process.argv.includes("--no-ai")) process.env.AI_API_KEY = "";
process.env.API_LIMIT_PER_MIN = "5000";
process.env.LOGIN_FAIL_LIMIT = "400";

const http = require("http");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

(async () => {
  const mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri());
  const auth = require("../src/services/auth.service");
  const { createApp } = require("../src/app");
  await auth.ensureSuperadmin();
  await auth.ensureCommitteePassword();

  const sup = (await require("../src/models/User").findOne({ studentId: "096" }));
  const team = [
    ["adm-1", "Rafiq Ahmed", "admin", "President", "Admin-Pass-2026"],
    ["adm-2", "Nusrat Jahan", "admin", "G.S", "Admin-Pass-2026"],
    ["exe-1", "Tanvir Hasan", "executive", "Advisor"],
    ["exe-2", "Mim Akter", "executive", ""],
    ["exe-3", "Sabbir Hossain", "executive", ""],
  ];
  for (const [id, name, role, title, pw] of team) {
    await auth.appointStaff(sup, { targetStudentId: id, targetName: name, targetRole: role, initialPassword: pw });
    if (title) await require("../src/models/User").updateOne({ studentId: id }, { $set: { designation: title } });
  }
  const routines = require("../src/services/routine.service");
  const times = ["07:00", "08:30", "10:00", "12:00"];
  for (let i = 1; i <= 40; i++) {
    await routines.submitRoutine({ studentId: `242-15-${100 + i}`, name: `Demo Student ${i}`, semesterSystem: i % 2 ? "tri" : "bi", station: "Collegate", routine: { Saturday: { first: times[i % 4], last: "11:15" }, Sunday: { first: times[(i + 1) % 4], last: "13:30" } } });
  }
  const complaints = require("../src/services/complaint.service");
  for (const m of ["The 8:30 bus from Station Road was very late today and nobody told us.", "Please add a bus from Tongi after 6 PM on Thursdays.", "The driver was rude to students at the Collegate stop."]) {
    await complaints.submitComplaint({ message: m }).catch(() => {});
  }

  const server = http.createServer(createApp({ mode: "full" })).listen(Number(process.env.PORT) || 5000, () => {
    console.log("\n  Transport Desk preview (throw-away data, nothing real is touched)\n");
    console.log("  Student site   http://localhost:" + server.address().port + "/");
    console.log("  Committee site http://localhost:" + server.address().port + "/admin/\n");
    console.log("  Owner (Superadmin)   ID 096        password Local-Admin-2026");
    console.log("  Admin                ID adm-1      password Admin-Pass-2026");
    console.log("  Executive            ID exe-1      password Local-Committee-2026 (the shared committee password)");
    console.log("  Student              any ID + name, no password\n");
    console.log(process.env.REQUIRE_2FA === "1" ? "  Two-step sign-in is REQUIRED for admins (use an authenticator app)." : "  Two-step sign-in is off here (npm run preview -- --2fa to try it).");
    console.log("  Press Ctrl+C to stop.\n");
  });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
