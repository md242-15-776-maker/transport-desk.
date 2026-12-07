/** Numbers for the committee dashboard. */
const { trusted } = require("../lib/mongooseSetup");
const User = require("../models/User");
const Student = require("../models/Student");
const Notice = require("../models/Notice");
const Complaint = require("../models/Complaint");
const Schedule = require("../models/Schedule");
const RouteMap = require("../models/RouteMap");
const Rules = require("../models/Rules");
const Question = require("../models/Question");
const { STAFF_ROLES, DAYS } = require("../config/constants");
const { calculateDemand } = require("../lib/demand");

async function dashboardStats() {
  const [students, bi, tri, notices, complaints, openComplaints, staff, schedule, routeMaps, rules, openQuestions] = await Promise.all([
    Student.countDocuments(),
    Student.countDocuments({ semesterSystem: "bi" }),
    Student.countDocuments({ semesterSystem: "tri" }),
    Notice.countDocuments(),
    Complaint.countDocuments(),
    Complaint.countDocuments({ resolved: false }),
    User.countDocuments({ role: trusted({ $in: STAFF_ROLES }) }),
    Schedule.findOne().lean(),
    RouteMap.findOne().lean(),
    Rules.findOne().lean(),
    Question.countDocuments({ answer: "" }),
  ]);
  return {
    students, bi, tri, notices, complaints, openComplaints, staff, openQuestions,
    regions: schedule?.regions?.length || 0,
    routes: routeMaps?.routes?.length || 0,
    rules: rules?.rulesList?.length || 0,
  };
}

/** Going-bus demand by day and time slot (counts only, no names or IDs): rows are days, columns are time slots. */
async function demandHeatmap() {
  const students = await Student.find({}, { semesterSystem: 1, station: 1, routine: 1, _id: 0 }).lean();
  const perDay = DAYS.map((day) => calculateDemand(students, day, "both").going);
  const slots = perDay[0].map((s) => ({ raw: s.raw, display: s.display }));
  const rows = DAYS.map((day, i) => ({ day, counts: perDay[i].map((s) => s.count) }));
  return { slots, rows, max: Math.max(1, ...rows.flatMap((r) => r.counts)) };
}

module.exports = { dashboardStats, demandHeatmap };
