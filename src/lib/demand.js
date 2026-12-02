/** Pure function: turns stored student routines into the per-bus demand board. No I/O. */
const { GOING_TIMES, COMING_TIMES } = require("../config/constants");

const STATION_KEY = { "Station Road": "SR", Kamarpara: "KP", Collegate: "Clg" };

function format12h(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

const createSlot = (time) => ({ display: format12h(time), raw: time, count: 0, Clg: 0, SR: 0, KP: 0 });

/**
 * @param {Array} students      lean student documents (semesterSystem, station, routine)
 * @param {string} day          one of DAYS
 * @param {string} systemFilter "bi" | "tri" | "both"
 */
function calculateDemand(students, day, systemFilter) {
  const going = GOING_TIMES.map(createSlot);
  const coming = COMING_TIMES.map(createSlot);
  let unmatchedCount = 0;

  const tally = (slots, times, time, stationKey) => {
    const i = times.indexOf(time);
    if (i === -1) return void unmatchedCount++;
    slots[i].count++;
    slots[i][stationKey]++;
  };

  for (const student of students) {
    if (systemFilter !== "both" && student.semesterSystem !== systemFilter) continue;
    const routine = student.routine && student.routine[day];
    if (!routine) continue;
    const stationKey = STATION_KEY[student.station] || "Clg";
    if (routine.first) tally(going, GOING_TIMES, routine.first, stationKey);
    if (routine.last) tally(coming, COMING_TIMES, routine.last, stationKey);
  }

  return { going, coming, unmatchedCount };
}

module.exports = { calculateDemand };
