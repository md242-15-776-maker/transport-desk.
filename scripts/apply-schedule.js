/**
 * Replace the saved bus schedule with the one in src/config/defaults.js (the Fall 2026 timetable).
 *
 *   npm run schedule:apply                 dry run: prints what would be saved, changes nothing
 *   npm run schedule:apply -- --confirm    writes to the database in MONGO_URI
 *
 * Only the schedule is replaced. Notices, rules, groups and routes are untouched.
 */
const mongoose = require("mongoose");

async function main() {
  const defaults = require("../src/config/defaults");
  const { cleanRegions } = require("../src/lib/sanitizers");
  const regions = cleanRegions(defaults.schedule.regions);
  const total = regions.reduce((n, r) => n + [...r.satThuRoutes, ...r.fridayRoutes].reduce((m, x) => m + x.stops.length, 0), 0);
  console.log(`Schedule to save: ${regions.length} region(s), ${total} bus times.`);
  if (!process.argv.includes("--confirm")) return console.log("Dry run. Add --confirm to write to MONGO_URI.");

  const config = require("../src/config");
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
  const Schedule = require("../src/models/Schedule");
  await Schedule.deleteMany({});
  await Schedule.create({ regions });
  console.log("Saved. Students see the new schedule on their next visit.");
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error("Failed:", e.message);
  process.exit(1);
});
