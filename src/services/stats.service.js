/** Numbers for the committee dashboard. */
const User = require("../models/User");
const Student = require("../models/Student");
const Notice = require("../models/Notice");
const Complaint = require("../models/Complaint");
const Schedule = require("../models/Schedule");
const RouteMap = require("../models/RouteMap");
const Rules = require("../models/Rules");
const Question = require("../models/Question");
const { STAFF_ROLES } = require("../config/constants");

async function dashboardStats() {
  const [students, bi, tri, notices, complaints, openComplaints, staff, schedule, routeMaps, rules, openQuestions] = await Promise.all([
    Student.countDocuments(),
    Student.countDocuments({ semesterSystem: "bi" }),
    Student.countDocuments({ semesterSystem: "tri" }),
    Notice.countDocuments(),
    Complaint.countDocuments(),
    Complaint.countDocuments({ resolved: false }),
    User.countDocuments({ role: { $in: STAFF_ROLES } }),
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

module.exports = { dashboardStats };
