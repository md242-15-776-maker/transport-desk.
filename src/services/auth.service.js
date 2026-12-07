/** Accounts, sign-in, sessions and committee management. Throws AppError; knows nothing about HTTP. */
const { trusted } = require("../lib/mongooseSetup");
const User = require("../models/User");
const Setting = require("../models/Setting");
const AppError = require("../errors/AppError");
const config = require("../config");
const { ROLES, STAFF_ROLES, SUPERADMIN_ID } = require("../config/constants");
const Media = require("../models/Media");
const { str, isId, socialLink } = require("../lib/validate");
const { attribution, OWNER_LABEL } = require("../lib/actor");
const Notice = require("../models/Notice");
const Rules = require("../models/Rules");
const Groups = require("../models/Groups");
const Knowledge = require("../models/Knowledge");
const Question = require("../models/Question");
const { hashPassword, verifyPassword, dummyHash, passwordProblem } = require("../lib/crypto");
const StudentAccount = require("../models/StudentAccount");
const sessions = require("./session.service");
const audit = require("./audit.service");
const twofa = require("./twofa.service");
const factsVersion = require("../lib/factsVersion");

const { maxFailedLogins: MAX_FAILED, lockMs: LOCK_MS } = config.auth;
const isStaff = (user) => STAFF_ROLES.includes(user.role);
const publicUser = (u) => ({ studentId: u.studentId, name: u.name, role: u.role });
/** Result of a successful credential check: the route turns it into a session cookie. */
const signedIn = (account, kind, extra = {}) => ({ account, kind, user: publicUser(account), ...extra });
const lockAccount = async (studentId) => {
  const u = await User.findOneAndUpdate({ studentId }, { $set: { lockUntil: new Date(Date.now() + LOCK_MS) } });
  if (u) {
    audit.record({ actor: { studentId, role: u.role }, action: "account-locked", target: studentId, status: 429 });
    require("../lib/alerts").count("lockouts", { threshold: 5, windowMs: 3600 * 1000, message: "several committee accounts were locked after wrong passwords" });
  }
};

/* ------------------------------------------------------------------ sign in */

/** Staff sign-in: password required; each attempt is reserved ATOMICALLY so parallel guesses cannot beat the lockout. */
/** The shared committee password hash (null until one is created). */
const committeeHash = async () => ((await Setting.findOne().lean()) || {}).committeePasswordHash || null;

async function signInStaff(user, { password, cleanName }) {
  const id = user.studentId;
  const now = new Date();
  if (user.lockUntil && user.lockUntil > now) {
    throw AppError.tooMany(`Too many wrong attempts. Try again in ${Math.ceil((user.lockUntil - now) / 60000)} minute(s).`);
  }
  if (user.lockUntil) await User.updateOne({ studentId: id }, { $set: { failedAttempts: 0, lockUntil: null } }); // lock expired

  const reserved = await User.findOneAndUpdate({ studentId: id }, { $inc: { failedAttempts: 1 } }, { returnDocument: "after" });
  if (!reserved) throw AppError.unauthorized("Incorrect ID or password.", { passwordRequired: true });
  if (reserved.failedAttempts > MAX_FAILED) {
    await lockAccount(id);
    throw AppError.tooMany("Too many wrong attempts. Try again in 15 minute(s).");
  }

  const expected = user.role === ROLES.EXECUTIVE ? await committeeHash() : user.passwordHash; // Admins + Superadmin: personal password
  const ok = typeof password === "string" && password.length <= 128 && (await verifyPassword(password, expected));
  if (!ok) {
    if (reserved.failedAttempts >= MAX_FAILED) await lockAccount(id);
    throw AppError.unauthorized(password ? "Incorrect ID or password." : "This is a staff account. Enter the staff password.", { passwordRequired: true });
  }

  const step = twofa.nextStep(user);
  if (step) {
    await User.updateOne({ studentId: id }, { $inc: { failedAttempts: -1 } }); // a correct password is not a failure; only wrong app codes count from here
    return { twoFactor: step, challenge: twofa.makeChallenge(user) }; // the app code (or enrolment) comes next
  }
  const set = { failedAttempts: 0, lockUntil: null, ...(cleanName ? { name: cleanName } : {}) };
  await User.updateOne({ studentId: id }, { $set: set });
  user.name = set.name || user.name;
  return signedIn(user, "staff", { message: "Welcome back!" });
}

/** Students: ID + name, no password, no privileges. Atomic upsert, so double taps never collide. */
async function signInStudent(studentId, cleanName) {
  if (!cleanName) throw AppError.badRequest("Student ID and Name are required.");
  const existed = !!(await StudentAccount.exists({ studentId }));
  const upsert = () =>
    StudentAccount.findOneAndUpdate({ studentId }, { $set: { name: cleanName } }, { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true });
  let account;
  try {
    account = await upsert();
  } catch (err) {
    if (err && err.code === 11000) account = await upsert(); // lost the insert race: the record exists now
    else throw err;
  }
  return signedIn(account, "student", { created: !existed, message: existed ? "Profile updated!" : "Profile created!" });
}

/**
 * @param mode "public" refuses staff (they sign in on the admin site); "admin" refuses students.
 */
async function login({ studentId, name, password, console: fromConsole }, mode) {
  if (!isId(studentId)) throw AppError.badRequest("Enter a valid Student ID.");
  const id = studentId.trim();
  const cleanName = str(name, 60);
  const user = await User.findOne({ studentId: id });

  if (mode === "public" && user && isStaff(user)) {
    throw AppError.forbidden("Committee members sign in on the admin site.", { adminUrl: config.adminUrl });
  }
  if (user && isStaff(user)) return signInStaff(user, { password, cleanName });
  // (a leftover role=student record from before accounts were split is ignored: students live in StudentAccount)

  if (!user && typeof password === "string" && password.length <= 128) await verifyPassword(password, await dummyHash()); // no timing leak
  // The committee console never signs students in (and never creates accounts): same answer as a wrong password, so nobody can tell
  // whether an ID exists. `console: true` is only a request to be treated that way, it grants nothing (local "full" mode serves both sites).
  if (mode === "admin" || fromConsole === true) throw AppError.unauthorized("Incorrect ID or password.", { passwordRequired: true });
  return signInStudent(id, cleanName);
}

/* ------------------------------------------------------------------ sessions & passwords */

/** Ends THIS device's session only. "Sign out everywhere" is signOutEverywhere(). */
async function logout(session) {
  await sessions.revokeOneHash(session.kind, session.jtiHash);
}

/** Ends every session of the person (all devices). Staff tokens are also invalidated through tokenVersion. */
async function signOutEverywhere(user, kind) {
  if (kind === "staff") {
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
  }
  await sessions.revokeAll(kind, user.studentId);
}

/** Own password of an Admin or the Superadmin. */
async function changePassword(user, { currentPassword, newPassword }) {
  if (!(await verifyPassword(currentPassword, user.passwordHash))) throw AppError.forbidden("Current password is incorrect.");
  const problem = passwordProblem(newPassword);
  if (problem) throw AppError.badRequest(problem);
  user.passwordHash = await hashPassword(newPassword);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  await sessions.revokeAll("staff", user.studentId);
  return signedIn(user, "staff");
}

/* ------------------------------------------------------------------ committee */

/** The Superadmin and Admins appoint Admins and Executives (and can set an Admin's password). Never yourself, never the Superadmin. */
async function appointStaff(actor, { targetStudentId, targetName, targetRole, initialPassword }) {
  if (!isId(targetStudentId)) throw AppError.badRequest("Enter a valid Student ID.");
  if (![ROLES.ADMIN, ROLES.EXECUTIVE].includes(targetRole)) throw AppError.badRequest("Allowed roles are 'admin' or 'executive'.");

  const id = targetStudentId.trim();
  if (id === actor.studentId) throw AppError.forbidden("You cannot change your own role.");

  let target = await User.findOne({ studentId: id });
  if (target && (target.isPermanentSuperAdmin || target.role === ROLES.SUPERADMIN)) throw AppError.forbidden("Cannot modify the Superadmin.");
  // Admins have the same power over Admins as over Executives (appoint, set a new password, retitle), except the very top: only the
  // Superadmin demotes or removes an Admin, so one Admin can never lock the others out.
  if (target && target.role === ROLES.ADMIN && targetRole !== ROLES.ADMIN && actor.role !== ROLES.SUPERADMIN) throw AppError.forbidden("Only the Superadmin can demote or remove an Admin.");

  // An Admin has a personal password (set here by the Superadmin; they can change it later). An Executive uses the committee password.
  const needsPassword = targetRole === ROLES.ADMIN && (!target || target.role !== ROLES.ADMIN || !target.passwordHash);
  if (needsPassword || (targetRole === ROLES.ADMIN && initialPassword)) {
    const problem = passwordProblem(initialPassword);
    if (problem) throw AppError.badRequest(`Set a password for this Admin. ${problem}`);
  }

  const name = str(targetName, 60);
  const student = !target ? await StudentAccount.findOne({ studentId: id }).lean() : null; // a student being appointed keeps the name they signed in with
  if (!target) target = new User({ studentId: id, name: name || (student && student.name) || "New Member", role: targetRole });
  else {
    target.role = targetRole;
    if (name) target.name = name;
  }
  if (targetRole === ROLES.EXECUTIVE) target.passwordHash = null; // Executives share the committee password
  else if (initialPassword) target.passwordHash = await hashPassword(initialPassword);
  target.failedAttempts = 0;
  target.lockUntil = null;
  target.tokenVersion = (target.tokenVersion || 0) + 1;
  await target.save();
  await sessions.revokeAll("staff", id);
  await sessions.revokeAll("student", id); // they sign in as committee from now on
  factsVersion.bump(); // the AI helper answers "who is the G.S" from the committee list
  return { message: `${target.name} is now ${targetRole}.`, user: publicUser(target) };
}

/** Demotes to a plain student account and revokes their sessions. */
/**
 * Who may remove whom:
 *  - the Superadmin is never removed, by anyone (including themselves)
 *  - an Admin can be removed by the Superadmin, or leave on their own; never by another Admin
 *  - an Executive can be removed by an Admin or the Superadmin, or leave on their own
 * Removing turns the person back into a plain student and clears their committee profile.
 */
async function removeStaff(actor, targetStudentId) {
  if (!isId(targetStudentId)) throw AppError.badRequest("Invalid Student ID.");
  const target = await User.findOne({ studentId: targetStudentId.trim() });
  if (!target || !isStaff(target)) throw AppError.notFound("Committee member not found.");
  if (target.isPermanentSuperAdmin || target.role === ROLES.SUPERADMIN) throw AppError.forbidden("The Superadmin cannot be removed.");

  const leaving = target.studentId === actor.studentId;
  if (!leaving) {
    if (actor.role === ROLES.SUPERADMIN) {
      /* may remove anyone below */
    } else if (actor.role === ROLES.ADMIN) {
      if (target.role !== ROLES.EXECUTIVE) throw AppError.forbidden("Only the Superadmin can remove an Admin. An Admin can only leave on their own.");
    } else throw AppError.forbidden("You can only remove yourself.");
  }

  const name = target.name;
  // Back to a plain student: the staff record is deleted (staff and students never share a collection) and a student account is kept.
  await StudentAccount.updateOne({ studentId: target.studentId }, { $set: { name } }, { upsert: true, setDefaultsOnInsert: true });
  await User.deleteOne({ studentId: target.studentId });
  await sessions.revokeAll("staff", target.studentId);
  factsVersion.bump();
  return leaving ? "You left the committee." : `${name} was removed from the committee.`;
}

/**
 * Edit a committee profile (title + optional WhatsApp / Instagram / Facebook).
 *  - you can always edit your own social links
 *  - the Superadmin can edit anyone; an Admin can edit Executives
 *  - the title (designation) can only be set by the Superadmin (anyone) or an Admin (for Executives), never by yourself unless Superadmin
 */
async function updateProfile(actor, body = {}) {
  const id = body.targetStudentId === undefined ? actor.studentId : body.targetStudentId;
  if (!isId(id)) throw AppError.badRequest("Invalid Student ID.");
  const target = await User.findOne({ studentId: id.trim() });
  if (!target || !isStaff(target)) throw AppError.notFound("Committee member not found.");

  const isSelf = target.studentId === actor.studentId;
  const mayEditOthers = actor.role === ROLES.SUPERADMIN || (actor.role === ROLES.ADMIN && [ROLES.EXECUTIVE, ROLES.ADMIN].includes(target.role)); // never the Superadmin (not an Admin or Executive)
  if (!isSelf && !mayEditOthers) throw AppError.forbidden("You can only edit your own profile.");
  // An Admin may give another Admin a title and nothing else (name, links and picture are that Admin's own, or the Superadmin's).
  if (!isSelf && actor.role === ROLES.ADMIN && target.role === ROLES.ADMIN && ["name", "whatsapp", "instagram", "facebook", "photo"].some((k) => body[k] !== undefined))
    throw AppError.forbidden("You can only give another Admin a title.");

  if (body.name !== undefined) {
    const name = str(body.name, 60);
    if (name.length < 2) throw AppError.badRequest("Please enter the name to show on the committee list.");
    target.name = name; // the name is the person's own to set (or the Superadmin's / the appointing Admin's)
  }

  const links = {};
  for (const kind of ["whatsapp", "instagram", "facebook"]) {
    if (body[kind] === undefined) continue;
    const url = socialLink(kind, body[kind]);
    if (url === null) throw AppError.badRequest(`That ${kind} link is not valid. Use the profile link${kind === "whatsapp" ? " or a phone number" : kind === "instagram" ? " or @username" : ""}.`);
    links[kind] = url;
  }

  if (body.photo !== undefined) {
    const photo = typeof body.photo === "string" ? body.photo.trim() : null;
    if (photo === "") target.photo = ""; // removed
    else {
      const id = photo && (photo.match(/^(?:\/api(?:\/v1)?\/media\/)?([0-9a-f]{24})$/i) || [])[1];
      if (!id || !(await Media.exists({ _id: id }))) throw AppError.badRequest("Upload the photo again. That picture could not be found.");
      target.photo = id.toLowerCase();
    }
  }

  if (body.designation !== undefined) {
    const designation = str(body.designation, 40);
    if (designation !== target.designation) {
      const mayTitle = actor.role === ROLES.SUPERADMIN || (actor.role === ROLES.ADMIN && !isSelf && [ROLES.EXECUTIVE, ROLES.ADMIN].includes(target.role)); // nobody titles themselves, except the Superadmin
      if (!mayTitle) throw AppError.forbidden("Only the Superadmin or an Admin can change a title.");
      target.designation = designation;
    }
  }
  Object.assign(target, links);
  await target.save();
  factsVersion.bump();
  return { message: "Profile saved.", user: listItem(target) };
}

const listStaff = () =>
  User.find({ role: trusted({ $in: STAFF_ROLES }) }, "studentId name role isPermanentSuperAdmin designation whatsapp instagram facebook photo createdAt").sort({ createdAt: 1 });

/** Read-only team list for any staff member: name, committee title, website role and picture. No IDs, no Superadmin. */
async function teamView() {
  const users = await User.find({ role: trusted({ $in: [ROLES.ADMIN, ROLES.EXECUTIVE] }) }, "name role designation photo createdAt").sort({ createdAt: 1 }).lean();
  return users.map((u) => ({ name: u.name, role: u.role, title: u.designation || DEFAULT_TITLE[u.role], photo: photoUrl(u.photo) }));
}

const photoUrl = (id) => (id ? "/api/v1/media/" + id : "");
const listItem = (u) => ({ studentId: u.studentId, name: u.name, role: u.role, designation: u.designation, whatsapp: u.whatsapp, instagram: u.instagram, facebook: u.facebook, photo: photoUrl(u.photo) });

/**
 * Public committee list, in three groups: "leader" (Advisor, President, G.S: shown big), "admin" and "executive".
 * The Superadmin is the owner of the site, not a committee member, so they are never listed. Never exposes IDs or roles.
 */
const DEFAULT_TITLE = { admin: "Admin", executive: "Executive" };
const LEADER_RANK = { president: 0, gs: 1, generalsecretary: 1, advisor: 2 }; // listed in this order: President, G.S, Advisor
const leaderRank = (title) => LEADER_RANK[String(title || "").toLowerCase().replace(/[^a-z]/g, "")];
async function committee() {
  const users = await User.find({ role: trusted({ $in: [ROLES.ADMIN, ROLES.EXECUTIVE] }) }, "name role designation whatsapp instagram facebook photo createdAt").sort({ createdAt: 1 }).lean();
  const people = users.map((u) => {
    const title = u.designation || DEFAULT_TITLE[u.role];
    const rank = leaderRank(title);
    // The committee's "Admin panel" is a title, not the website role: an Executive titled "Admin Panel" is listed there.
    const adminPanel = String(title).toLowerCase().replace(/[^a-z]/g, "") === "adminpanel";
    const group = rank !== undefined ? "leader" : u.role === ROLES.EXECUTIVE && !adminPanel ? "executive" : "admin";
    return { rank: rank ?? 9, group, name: u.name, title, whatsapp: u.whatsapp || "", instagram: u.instagram || "", facebook: u.facebook || "", photo: photoUrl(u.photo) };
  });
  const groupOrder = { leader: 0, admin: 1, executive: 2 };
  return people.sort((x, y) => groupOrder[x.group] - groupOrder[y.group] || x.rank - y.rank).map(({ rank, ...rest }) => rest); // eslint-disable-line no-unused-vars
}

/**
 * Change the ONE password the Executives sign in with. Admins and the Superadmin only (the route enforces it).
 * The person changing it proves themselves with their OWN password. Every Executive is signed out at once, so a leaked
 * password stops working everywhere. Admins and the Superadmin sign in with personal passwords and stay signed in.
 */
async function changeCommitteePassword(actor, { currentPassword, newPassword }) {
  if (typeof currentPassword !== "string" || !(await verifyPassword(currentPassword, actor.passwordHash))) {
    // Admins and the Superadmin may set the committee password anyway, so telling them they typed it in the wrong box leaks nothing.
    const hash = typeof currentPassword === "string" ? await committeeHash() : null;
    if (hash && (await verifyPassword(currentPassword, hash))) throw AppError.forbidden("That is the committee password. In the first box type your OWN sign-in password; the committee password goes in the second box only if you want to change it.");
    throw AppError.forbidden("Your own password is incorrect.");
  }
  const problem = passwordProblem(newPassword);
  if (problem) throw AppError.badRequest(problem);
  await Setting.findOneAndUpdate({}, { $set: { committeePasswordHash: await hashPassword(newPassword), committeePasswordUpdatedBy: attribution(actor) } }, { upsert: true });
  const execs = await User.find({ role: ROLES.EXECUTIVE }, "studentId").lean();
  await User.updateMany({ role: ROLES.EXECUTIVE }, { $inc: { tokenVersion: 1 }, $set: { failedAttempts: 0, lockUntil: null } }); // the Executives' sessions end; Admins have their own passwords
  await Promise.all(execs.map((e) => sessions.revokeAll("staff", e.studentId)));
}

/* ------------------------------------------------------------------ bootstrap */

/** Creates the first committee password (from COMMITTEE_PASSWORD, or a one-time generated one) when none exists yet. */
async function ensureCommitteePassword() {
  if (await committeeHash()) return;
  const fromEnv = config.committeePassword;
  let password = fromEnv;
  if (fromEnv && passwordProblem(fromEnv)) {
    console.error("[security] COMMITTEE_PASSWORD is too weak (8-128 chars, not common). Ignoring it.");
    password = "";
  }
  if (!password) {
    password = require("crypto").randomBytes(12).toString("base64url");
    console.warn(`\n[security] No COMMITTEE_PASSWORD set. One-time committee password: ${password}\n           Admins and Executives sign in with their own ID + this password. Change it in the console (My account).\n`);
  }
  await Setting.findOneAndUpdate({}, { $set: { committeePasswordHash: await hashPassword(password) } }, { upsert: true });
}


/** Makes sure staff ID 096 exists with a password (from SUPERADMIN_PASSWORD, or a one-time generated one). */
async function ensureSuperadmin() {
  const fromEnv = config.superadminPassword;
  let user = await User.findOne({ studentId: SUPERADMIN_ID });
  if (!user) user = new User({ studentId: SUPERADMIN_ID, name: config.superadminName || "Superadmin" });
  else if (user.name === "Superadmin" && config.superadminName) user.name = config.superadminName; // only replaces the untouched default, never a name the owner chose
  user.role = ROLES.SUPERADMIN;
  user.isPermanentSuperAdmin = true;

  if (fromEnv) {
    if (passwordProblem(fromEnv)) console.error("[security] SUPERADMIN_PASSWORD is too weak (8-128 chars, not common). Ignoring it.");
    else if (!user.passwordHash || !(await verifyPassword(fromEnv, user.passwordHash))) {
      user.passwordHash = await hashPassword(fromEnv);
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      user.failedAttempts = 0;
      user.lockUntil = null;
    }
  }
  if (!user.passwordHash) {
    const generated = require("crypto").randomBytes(12).toString("base64url");
    user.passwordHash = await hashPassword(generated);
    console.warn(`\n[security] No SUPERADMIN_PASSWORD set. One-time password for staff ID ${SUPERADMIN_ID}: ${generated}\n           Set SUPERADMIN_PASSWORD in your environment to choose your own.\n`);
  }
  await user.save();
  await hideOwnerName([user.name, "Superadmin", config.superadminName]);
}

/**
 * The owner's name must not appear anywhere on the site. New changes are credited to OWNER_LABEL (lib/actor.js);
 * this also rewrites anything saved earlier with the owner's name. Safe to run on every start.
 */
async function hideOwnerName(names) {
  const list = [...new Set(names.filter((n) => typeof n === "string" && n.trim()))];
  if (!list.length) return;
  const fix = (Model, field) => Model.updateMany({ [field]: trusted({ $in: list }) }, { $set: { [field]: OWNER_LABEL } });
  await Promise.all([
    fix(Notice, "authorName"), fix(Rules, "updatedBy"), fix(Groups, "updatedBy"), fix(Knowledge, "updatedBy"),
    fix(Question, "answeredBy"), fix(Media, "uploadedBy"), fix(Setting, "committeePasswordUpdatedBy"),
  ]);
}

/** After the app code was accepted: this is the signed-in result the route turns into a session. */
const completeTwoFactor = (user) => signedIn(user, "staff", { message: "Welcome back!" });

module.exports = { completeTwoFactor, login, logout, signOutEverywhere, changePassword, appointStaff, removeStaff, updateProfile, changeCommitteePassword, ensureCommitteePassword, listStaff, teamView, committee, ensureSuperadmin, publicUser };
