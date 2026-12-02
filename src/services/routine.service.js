/** Student class routines and the live demand board. */
const Student = require("../models/Student");
const AppError = require("../errors/AppError");
const { DAYS, STATIONS, SEMESTER_SYSTEMS } = require("../config/constants");
const { str, isId } = require("../lib/validate");
const { cleanRoutine } = require("../lib/sanitizers");
const { calculateDemand } = require("../lib/demand");

// Tiny cache so a flood of GET /demand cannot hammer the database. Cleared whenever a routine is saved.
const MAX_STUDENTS = 40000; // far above the number of real riders
const CACHE_MS = 10 * 1000;
const demandCache = new Map();

async function submitRoutine({ studentId, name, semesterSystem, station, routine } = {}) {
  if (!isId(studentId) || !str(name, 60) || !SEMESTER_SYSTEMS.includes(semesterSystem)) {
    throw AppError.badRequest("Please fill in a valid Student ID, name and semester system.");
  }
  // Bot defence: a flood of made-up IDs must not grow the board (and the dashboard query) without limit. Existing students can always update.
  if (!(await Student.exists({ studentId: studentId.trim() })) && (await Student.estimatedDocumentCount()) >= MAX_STUDENTS) {
    throw AppError.tooMany("The routine board is full right now. Please try again later or contact the committee.");
  }
  await Student.findOneAndUpdate(
    { studentId: studentId.trim() },
    { $set: { name: str(name, 60), semesterSystem, station: STATIONS.includes(station) ? station : STATIONS[0], routine: cleanRoutine(routine) } },
    { upsert: true, returnDocument: "after", runValidators: true }
  );
  demandCache.clear();
}

/** Only counts leave the server: no names, no IDs. Unknown day/filter values fall back to safe defaults. */
async function getDemand({ day, filter } = {}) {
  const safeDay = DAYS.includes(day) ? day : DAYS[0];
  const safeFilter = ["bi", "tri", "both"].includes(filter) ? filter : "both";
  const key = `${safeDay}|${safeFilter}`;

  const hit = demandCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;

  const students = await Student.find({}, { semesterSystem: 1, station: 1, routine: 1, _id: 0 }).lean();
  const data = calculateDemand(students, safeDay, safeFilter);
  demandCache.set(key, { at: Date.now(), data });
  return data;
}

module.exports = { submitRoutine, getDemand };
