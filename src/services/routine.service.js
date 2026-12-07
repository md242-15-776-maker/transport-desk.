/** Student class routines and the live demand board. */
const crypto = require("crypto");
const Student = require("../models/Student");
const { sha256 } = require("../lib/crypto");
const AppError = require("../errors/AppError");
const { DAYS, STATIONS, SEMESTER_SYSTEMS } = require("../config/constants");
const { str, isId } = require("../lib/validate");
const { cleanRoutine } = require("../lib/sanitizers");
const { calculateDemand } = require("../lib/demand");

// Tiny cache so a flood of GET /demand cannot hammer the database. Cleared whenever a routine is saved.
const MAX_STUDENTS = 40000; // far above the number of real riders
const CACHE_MS = 10 * 1000;
const demandCache = new Map();

/** Each ID may be taken over at most this often (a student really switching phones does it once or twice). */
const MAX_TAKEOVERS_PER_HOUR = 5;
const takeovers = new Map();
function takeoverAllowed(id) {
  const now = Date.now();
  const recent = (takeovers.get(id) || []).filter((t) => now - t < 3600 * 1000);
  if (recent.length >= MAX_TAKEOVERS_PER_HOUR) return false;
  takeovers.set(id, [...recent, now]);
  if (takeovers.size > 5000) takeovers.clear();
  return true;
}

/**
 * Saves a routine. No password, no extra step (S9): the first save hands this phone a secret key (httpOnly cookie, only its hash is
 * stored). Saving again with the key just works. Saving an existing ID WITHOUT the key (new phone, cleared cookies, or someone
 * guessing an ID) is still accepted, so no student is ever locked out, but the old version is kept and the record is flagged for
 * the committee, who can restore it. Returns { newKey } when the caller should store a new key.
 */
async function submitRoutine({ studentId, name, semesterSystem, station, routine } = {}, deviceKey) {
  if (!isId(studentId) || !str(name, 60) || !SEMESTER_SYSTEMS.includes(semesterSystem)) {
    throw AppError.badRequest("Please fill in a valid Student ID, name and semester system.");
  }
  const id = studentId.trim();
  const existing = await Student.findOne({ studentId: id });
  // Bot defence: a flood of made-up IDs must not grow the board (and the dashboard query) without limit. Existing students can always update.
  if (!existing && (await Student.estimatedDocumentCount()) >= MAX_STUDENTS) {
    throw AppError.tooMany("The routine board is full right now. Please try again later or contact the committee.");
  }
  const fields = { name: str(name, 60), semesterSystem, station: STATIONS.includes(station) ? station : STATIONS[0], routine: cleanRoutine(routine) };
  const hasKey = typeof deviceKey === "string" && /^[A-Za-z0-9_-]{43}$/.test(deviceKey);
  const owner = !!(existing && existing.deviceKeyHash && hasKey && sha256(deviceKey) === existing.deviceKeyHash);

  let result = {};
  const set = { ...fields };
  if (!existing || !existing.deviceKeyHash || owner) {
    // new student, an older record nobody has claimed yet, or the owner's own phone
    if (!owner) {
      const key = crypto.randomBytes(32).toString("base64url");
      set.deviceKeyHash = sha256(key);
      result.newKey = key;
    }
  } else {
    if (!takeoverAllowed(id)) throw AppError.tooMany("This Student ID was changed from another device a few times already. Please try again in an hour or ask the committee.");
    const key = crypto.randomBytes(32).toString("base64url");
    set.deviceKeyHash = sha256(key);
    set.replaced = true;
    set.replacedAt = new Date();
    set.previous = { name: existing.name, semesterSystem: existing.semesterSystem, station: existing.station, routine: existing.routine ? existing.routine.toObject() : null, at: new Date() };
    result.newKey = key;
  }
  await Student.findOneAndUpdate({ studentId: id }, { $set: set }, { upsert: true, returnDocument: "after", runValidators: true });
  demandCache.clear();
  return result;
}

/* ---- committee: records saved from a new device ---- */
const flagged = () => Student.find({ replaced: true }, "studentId name replacedAt").sort({ replacedAt: -1 }).limit(200).lean();

async function restorePrevious(studentId) {
  const s = await Student.findOne({ studentId, replaced: true });
  if (!s) throw AppError.notFound("Nothing to restore for that student.");
  const prev = s.previous;
  if (prev) {
    s.name = prev.name;
    s.semesterSystem = prev.semesterSystem;
    s.station = prev.station;
    s.routine = prev.routine;
  }
  s.replaced = false;
  s.replacedAt = null;
  s.previous = null;
  s.deviceKeyHash = null; // nobody holds the key now: the true owner's next save claims it again
  await s.save();
  demandCache.clear();
}

async function dismissFlag(studentId) {
  const r = await Student.updateOne({ studentId, replaced: true }, { $set: { replaced: false, replacedAt: null, previous: null } });
  if (!r.matchedCount) throw AppError.notFound("Nothing to dismiss for that student.");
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

module.exports = { submitRoutine, getDemand, flagged, restorePrevious, dismissFlag };
