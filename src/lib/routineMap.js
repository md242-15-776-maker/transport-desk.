/**
 * Turns what the AI read from a class-routine picture into bus choices. Pure functions, no I/O.
 * Nothing the model says is trusted: only a time of day per weekday is kept, everything else is dropped.
 */
const { DAYS, GOING_TIMES, COMING_TIMES } = require("../config/constants");

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const mins = (hhmm) => {
  const m = TIME.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const BUFFER_BEFORE_CLASS = 60; // the bus must leave at least this long before the first class

/** Latest going bus leaving at least an hour before the first class; the earliest bus if the class is very early. */
const pickGoing = (start) => {
  const fit = GOING_TIMES.filter((t) => mins(t) <= start - BUFFER_BEFORE_CLASS);
  return fit.length ? fit[fit.length - 1] : GOING_TIMES[0];
};
/** Earliest coming bus after the last class ends; the last bus if the class runs late. */
const pickComing = (end) => COMING_TIMES.find((t) => mins(t) >= end) || COMING_TIMES[COMING_TIMES.length - 1];

/** Finds the JSON object in the model's text (it may add fences or a sentence) and parses it; null when there is none. */
function extractJson(text) {
  if (typeof text !== "string") return null;
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a === -1 || b <= a) return null;
  try {
    const v = JSON.parse(text.slice(a, b + 1));
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** No class starts before 7 am: a time like 01:30 means 1:30 PM that the model forgot to convert to 24-hour. */
const afternoon = (m) => (m !== null && m < 7 * 60 ? m + 12 * 60 : m);

const DAY_ALIASES = { sat: "Saturday", saturday: "Saturday", sun: "Sunday", sunday: "Sunday", mon: "Monday", monday: "Monday", tue: "Tuesday", tues: "Tuesday", tuesday: "Tuesday", wed: "Wednesday", wednesday: "Wednesday", thu: "Thursday", thur: "Thursday", thurs: "Thursday", thursday: "Thursday" };

/**
 * The model lists every class it sees: { classes: [{ day, start, end }, ...] }. The first start and the last end of each day are worked out
 * HERE (models read a table well but add up badly). Also accepts the older { Saturday: {start,end}, ... } shape.
 */
function fromClasses(parsed) {
  if (!parsed || typeof parsed !== "object") return {};
  const list = Array.isArray(parsed.classes) ? parsed.classes.slice(0, 200) : null;
  if (!list) return parsed;
  const days = {};
  for (const c of list) {
    if (!c || typeof c !== "object") continue;
    const day = DAY_ALIASES[String(c.day).trim().toLowerCase().replace(/[^a-z]/g, "")];
    const start = afternoon(mins(String(c.start)));
    const end = afternoon(mins(String(c.end)));
    if (!day || start === null || end === null || end <= start) continue;
    const d = days[day] || (days[day] = { start, end });
    d.start = Math.min(d.start, start);
    d.end = Math.max(d.end, end);
  }
  const out = {};
  for (const [day, d] of Object.entries(days)) out[day] = { start: `${String(Math.floor(d.start / 60)).padStart(2, "0")}:${String(d.start % 60).padStart(2, "0")}`, end: `${String(Math.floor(d.end / 60)).padStart(2, "0")}:${String(d.end % 60).padStart(2, "0")}` };
  return out;
}

/** { Saturday: {start:"08:30", end:"13:00"} | null, ... } -> { routine: {Saturday:{first,last}|null,...}, found: n } */
function toBusChoices(parsed) {
  const routine = {};
  const read = {}; // what was read per day (shown to the student so a misread is easy to spot)
  let found = 0;
  const src = fromClasses(parsed);
  for (const day of DAYS) {
    const d = Object.prototype.hasOwnProperty.call(src, day) ? src[day] : null;
    const start = d && typeof d === "object" ? mins(String(d.start)) : null;
    const end = d && typeof d === "object" ? mins(String(d.end)) : null;
    if (start === null || end === null || end <= start) {
      routine[day] = null;
      continue;
    }
    routine[day] = { first: pickGoing(start), last: pickComing(end) };
    read[day] = { start: src[day].start, end: src[day].end };
    found++;
  }
  return { routine, found, read };
}

module.exports = { extractJson, toBusChoices, fromClasses, pickGoing, pickComing };
