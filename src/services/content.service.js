/**
 * Committee-managed content: notices, bus schedule, route maps, rules, and the default
 * data seeded on first launch. Each "singleton" document (schedule, route maps, rules) is
 * read with findOne() and replaced wholesale with a sanitized payload.
 */
const Notice = require("../models/Notice");
const { trusted } = require("../lib/mongooseSetup");
const Schedule = require("../models/Schedule");
const ScheduleVersion = require("../models/ScheduleVersion");
const RouteMap = require("../models/RouteMap");
const Rules = require("../models/Rules");
const Groups = require("../models/Groups");
const Knowledge = require("../models/Knowledge");
const factsVersion = require("../lib/factsVersion");
const { attribution } = require("../lib/actor");
const AppError = require("../errors/AppError");
const { str, isObjectId, isMessengerUrl } = require("../lib/validate");
const { cleanRegions, cleanRouteMaps, cleanRules, cleanKnowledge, cleanGroups } = require("../lib/sanitizers");
const defaults = require("../config/defaults");

/* ----- generic singleton helpers ----- */
async function readOrSeed(Model, seed) {
  return (await Model.findOne()) || Model.create(seed);
}
async function replaceSingleton(Model, fields, runValidators = false) {
  const saved = await Model.findOneAndUpdate({}, { $set: fields }, { returnDocument: "after", upsert: true, runValidators });
  factsVersion.bump(); // the AI helper reads schedule, routes, rules and knowledge: refresh its cached facts
  return saved;
}

/* ----- notices ----- */
/** What students see: published, not expired, pinned first. */
const listNotices = (now = new Date()) =>
  Notice.find(trusted({ $and: [{ $or: [{ publishAt: null }, { publishAt: trusted({ $lte: now }) }] }, { $or: [{ expiresAt: null }, { expiresAt: trusted({ $gt: now }) }] }] }))
    .sort({ pinned: -1, createdAt: -1 })
    .limit(100);

/** What staff see: everything, including scheduled and expired notices. */
const listAllNotices = () => Notice.find().sort({ pinned: -1, createdAt: -1 }).limit(200);

/** An optional date from the client: a string that parses, within a year; anything else is refused. */
function optionalDate(value, label) {
  if (value === undefined || value === null || value === "") return null;
  const t = typeof value === "string" ? Date.parse(value) : NaN;
  if (Number.isNaN(t)) throw AppError.badRequest(`${label} is not a valid date.`);
  if (Math.abs(t - Date.now()) > 366 * 86400000) throw AppError.badRequest(`${label} must be within a year of today.`);
  return new Date(t);
}

async function createNotice(author, body) {
  const title = str(body && body.title, 120);
  const content = str(body && body.content, 2000);
  if (!title || !content) throw AppError.badRequest("Title and content are required.");
  const publishAt = optionalDate(body.publishAt, "Publish date");
  const expiresAt = optionalDate(body.expiresAt, "Expiry date");
  if (publishAt && expiresAt && expiresAt <= publishAt) throw AppError.badRequest("The expiry must be after the publish date.");
  return Notice.create({ title, content, authorName: attribution(author), important: body.important === true, pinned: body.pinned === true, publishAt, expiresAt });
}

async function pinNotice(id, pinned) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid notice id.");
  if (typeof pinned !== "boolean") throw AppError.badRequest("pinned must be true or false.");
  const doc = await Notice.findByIdAndUpdate(id, { $set: { pinned } }, { returnDocument: "after" });
  if (!doc) throw AppError.notFound("Notice not found.");
  return doc;
}

async function deleteNotice(id) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid notice id.");
  await Notice.findByIdAndDelete(id);
}

/* ----- bus schedule ----- */
const getSchedule = () => readOrSeed(Schedule, defaults.schedule);

const KEEP_VERSIONS = 20;

/** Saves the schedule and keeps a snapshot of it (newest KEEP_VERSIONS only) so a bad edit can be rolled back. */
async function saveSchedule(body, actorId = "", note = "") {
  const regions = cleanRegions(body && body.regions);
  if (!regions.length) throw AppError.badRequest("At least one region is required.");
  if (!(await ScheduleVersion.estimatedDocumentCount())) {
    const before = await Schedule.findOne().lean(); // the very first save also keeps what was there, so it can be rolled back
    if (before && before.regions && before.regions.length) await ScheduleVersion.create({ regions: before.regions, savedBy: "", note: "Before the first tracked save" });
  }
  const saved = await replaceSingleton(Schedule, { regions });
  await ScheduleVersion.create({ regions, savedBy: String(actorId).slice(0, 24), note: String(note).slice(0, 80) });
  const old = await ScheduleVersion.find({}, "_id").sort({ at: -1 }).skip(KEEP_VERSIONS).lean();
  if (old.length) await ScheduleVersion.deleteMany({ _id: { $in: old.map((v) => v._id) } });
  return saved;
}

const listScheduleVersions = async () =>
  (await ScheduleVersion.find({}).sort({ at: -1 }).limit(KEEP_VERSIONS).lean()).map((v) => ({
    id: String(v._id), at: v.at, savedBy: v.savedBy, note: v.note,
    regions: v.regions.length, routes: v.regions.reduce((n, r) => n + ((r.satThuRoutes || []).length + (r.fridayRoutes || []).length), 0),
  }));

async function restoreScheduleVersion(id, actorId) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid version.");
  const v = await ScheduleVersion.findById(id).lean();
  if (!v) throw AppError.notFound("That version no longer exists.");
  return saveSchedule({ regions: v.regions }, actorId, "Restored an earlier version");
}

/* ----- route maps ----- */
const getRouteMaps = () => readOrSeed(RouteMap, defaults.routeMaps);

async function saveRouteMaps(body) {
  const routes = cleanRouteMaps(body && body.routes);
  if (!routes.length) throw AppError.badRequest("At least one route is required.");
  return replaceSingleton(RouteMap, { routes });
}

/* ----- rules & guidelines ----- */
const getRules = () => readOrSeed(Rules, defaults.rules);

async function saveRules(editor, body) {
  const next = cleanRules(body);
  if (!next.rulesList.length) throw AppError.badRequest("Add at least one rule before saving.");
  return replaceSingleton(Rules, { ...next, updatedBy: attribution(editor) }, true);
}

/* ----- AI knowledge (staff only) ----- */
const getKnowledge = () => readOrSeed(Knowledge, defaults.knowledge);

async function saveKnowledge(editor, body) {
  return replaceSingleton(Knowledge, { ...cleanKnowledge(body), updatedBy: attribution(editor) });
}

/* ----- community groups (Messenger links) ----- */
const getGroups = () => readOrSeed(Groups, defaults.groups);

async function saveGroups(editor, body) {
  const rows = cleanGroups(body);
  const missingName = rows.find((g) => !g.name);
  if (missingName) throw AppError.badRequest("Every group needs a name.");
  const bad = rows.find((g) => !isMessengerUrl(g.url));
  if (bad) throw AppError.badRequest(`"${bad.name}": use a Messenger or Facebook group link (https://m.me/... or https://www.facebook.com/...).`);
  // the "as of" date moves only when the typed member count actually changes
  const previous = ((await Groups.findOne().lean()) || { groups: [] }).groups;
  const now = new Date();
  const groups = rows.map(({ name, description, url, members }) => {
    const before = previous.find((p) => p.url === url);
    const membersAsOf = members === null ? null : before && before.members === members && before.membersAsOf ? before.membersAsOf : now;
    return { name, description, url, members, membersAsOf };
  });
  return replaceSingleton(Groups, { groups, updatedBy: attribution(editor) }, true);
}

module.exports = { getKnowledge, saveKnowledge, listNotices, listAllNotices, createNotice, pinNotice, deleteNotice, getSchedule, saveSchedule, listScheduleVersions, restoreScheduleVersion, getRouteMaps, saveRouteMaps, getRules, saveRules, getGroups, saveGroups };
