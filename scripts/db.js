/**
 * Database maintenance. Uses MONGO_URI from .env and the real models (no duplicate schemas).
 *
 *   npm run db:inspect                 list collections with one sample document each
 *   npm run db:seed -- --confirm       add 1,000 fake students (IDs start with "seed-") for demos
 *   npm run db:clear -- --confirm      remove ONLY the fake "seed-" students
 *   npm run db:clear -- --all --confirm  remove EVERY student routine (real ones too!)
 */
const mongoose = require("mongoose");
const config = require("../src/config");
const Student = require("../src/models/Student");
const { DAYS, GOING_TIMES, COMING_TIMES, SEMESTER_SYSTEMS, STATIONS } = require("../src/config/constants");

const args = process.argv.slice(2);
const command = args.find((a) => !a.startsWith("--"));
const flag = (name) => args.includes(`--${name}`);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function fakeStudent(i) {
  const routine = {};
  for (const day of DAYS) routine[day] = Math.random() < 0.15 ? null : { first: pick(GOING_TIMES), last: pick(COMING_TIMES) };
  return { studentId: `seed-${1000 + i}`, name: `Student ${i}`, semesterSystem: SEMESTER_SYSTEMS[i % 2], station: pick(STATIONS), routine };
}

const commands = {
  async inspect() {
    for (const { name } of await mongoose.connection.db.listCollections().toArray()) {
      const sample = await mongoose.connection.db.collection(name).findOne({});
      console.log(`\n${name}:`, sample ? JSON.stringify(sample, null, 2) : "(empty)");
    }
  },

  async seed() {
    if (!flag("confirm")) throw new Error("Adds 1,000 fake students to the database in MONGO_URI. Re-run with --confirm.");
    await Student.deleteMany({ studentId: /^seed-/ });
    await Student.insertMany(Array.from({ length: 1000 }, (_, i) => fakeStudent(i + 1)), { ordered: false });
    console.log("Seeded 1,000 fake students (IDs start with seed-).");
  },

  async clear() {
    if (!flag("confirm")) throw new Error("This deletes data in the database from MONGO_URI. Re-run with --confirm.");
    const filter = flag("all") ? {} : { studentId: /^seed-/ };
    const { deletedCount } = await Student.deleteMany(filter);
    console.log(`Removed ${deletedCount} student routine(s)${flag("all") ? " (ALL)" : " (seed-only)"}.`);
  },
};

(async () => {
  try {
    if (!commands[command]) throw new Error(`Unknown command. Use one of: ${Object.keys(commands).join(", ")}`);
    if (!process.env.MONGO_URI) throw new Error("Set MONGO_URI in your .env first.");
    await mongoose.connect(config.mongoUri);
    await commands[command]();
    process.exit(0);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
})();
