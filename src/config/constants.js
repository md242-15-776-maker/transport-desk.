/** Domain constants shared by services, validators and models. Never hardcode these elsewhere. */

const ROLES = Object.freeze({
  SUPERADMIN: "superadmin",
  ADMIN: "admin",
  EXECUTIVE: "executive",
  STUDENT: "student",
});

const STAFF_ROLES = Object.freeze([ROLES.SUPERADMIN, ROLES.ADMIN, ROLES.EXECUTIVE]);
const SUPERADMIN_ID = "096";

const DAYS = Object.freeze(["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"]);
const STATIONS = Object.freeze(["Collegate", "Station Road", "Kamarpara"]);
const SEMESTER_SYSTEMS = Object.freeze(["bi", "tri"]);

const GOING_TIMES = Object.freeze(["07:00", "08:30", "10:00", "12:00"]);
const COMING_TIMES = Object.freeze(["11:15", "13:30", "16:20", "18:10"]);

const COMPLAINT_STATUSES = Object.freeze(["Open", "Seen", "Resolved"]);
const COMPLAINT_CATEGORIES = Object.freeze(["bus", "driver", "schedule", "route", "other"]);

module.exports = {
  ROLES,
  STAFF_ROLES,
  SUPERADMIN_ID,
  DAYS,
  STATIONS,
  SEMESTER_SYSTEMS,
  GOING_TIMES,
  COMING_TIMES,
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
};
