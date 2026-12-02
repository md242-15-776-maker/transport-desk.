/**
 * Committee-managed content: notices, bus schedule, route maps, rules, and the default
 * data seeded on first launch. Each "singleton" document (schedule, route maps, rules) is
 * read with findOne() and replaced wholesale with a sanitized payload.
 */
const Notice = require("../models/Notice");
const Schedule = require("../models/Schedule");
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
const listNotices = () => Notice.find().sort({ createdAt: -1 }).limit(100);

async function createNotice(author, body) {
  const title = str(body && body.title, 120);
  const content = str(body && body.content, 2000);
  if (!title || !content) throw AppError.badRequest("Title and content are required.");
  return Notice.create({ title, content, authorName: attribution(author), important: body.important === true });
}

async function deleteNotice(id) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid notice id.");
  await Notice.findByIdAndDelete(id);
}

/* ----- bus schedule ----- */
const getSchedule = () => readOrSeed(Schedule, defaults.schedule);

async function saveSchedule(body) {
  const regions = cleanRegions(body && body.regions);
  if (!regions.length) throw AppError.badRequest("At least one region is required.");
  return replaceSingleton(Schedule, { regions });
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

module.exports = { getKnowledge, saveKnowledge, listNotices, createNotice, deleteNotice, getSchedule, saveSchedule, getRouteMaps, saveRouteMaps, getRules, saveRules, getGroups, saveGroups };
