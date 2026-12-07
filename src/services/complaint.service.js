/** Anonymous complaint box. Nothing identifying the sender is ever stored. */
const crypto = require("crypto");
const Complaint = require("../models/Complaint");
const AppError = require("../errors/AppError");
const { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } = require("../config/constants");
const { str, isObjectId } = require("../lib/validate");

const MAX_COMPLAINTS = 20000; // the committee must clear the inbox before more arrive
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I: easy to read out and type
const hashCode = (code) => crypto.createHash("sha256").update(code).digest("hex");

/** A fresh tracking code like "K7M2Q-9XH4T" (50 random bits). */
function newCode() {
  const pick = () => Array.from(crypto.randomBytes(5), (b) => CODE_CHARS[b % 32]).join("");
  return `${pick()}-${pick()}`;
}
const normalise = (raw) => String(typeof raw === "string" ? raw : "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const tidy = (raw) => {
  const c = normalise(raw);
  return c.length === 10 ? `${c.slice(0, 5)}-${c.slice(5)}` : "";
};

async function submitComplaint(body = {}) {
  const code = newCode();
  if (body.website) return { code }; // honeypot: real people never fill this hidden field, so bots are dropped silently
  const message = str(body.message, 2000);
  if (message.length < 10) throw AppError.badRequest("Please describe the problem in at least 10 characters.");
  const category = COMPLAINT_CATEGORIES.includes(body.category) ? body.category : "other";
  // Bot defence: the same text again is spam (the sender still sees "thank you"), and the inbox has a ceiling.
  if (await Complaint.exists({ message })) return { code };
  if ((await Complaint.estimatedDocumentCount()) >= MAX_COMPLAINTS) throw AppError.tooMany("The complaint box is full right now. Please try again later or contact the committee.");
  await Complaint.create({ message, category, codeHash: hashCode(code) });
  return { code };
}

/** What the sender may see: status and the committee's reply. Never the message, never anything else. */
async function statusByCode(raw) {
  const code = tidy(raw);
  const found = code && (await Complaint.findOne({ codeHash: hashCode(code) }).select("status reply repliedAt"));
  if (!found) throw AppError.notFound("No complaint matches that code. Check it and try again.");
  return { status: found.status, reply: found.reply || "", repliedAt: found.repliedAt || null };
}

const listComplaints = () => Complaint.find().select("-codeHash").sort({ createdAt: -1 }).limit(200);

async function setResolved(id, resolved) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid id.");
  const on = resolved === true;
  return Complaint.findByIdAndUpdate(id, { $set: { resolved: on, status: on ? "Resolved" : "Open" } }, { returnDocument: "after" }).select("-codeHash");
}

/** Staff answer: status and an optional reply shown to the sender. */
async function setReply(id, body = {}) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid id.");
  const set = {};
  if (typeof body.status === "string") {
    if (!COMPLAINT_STATUSES.includes(body.status)) throw AppError.badRequest("Invalid status.");
    set.status = body.status;
    set.resolved = body.status === "Resolved";
  }
  if (body.reply !== undefined) {
    if (typeof body.reply !== "string") throw AppError.badRequest("Reply must be text.");
    set.reply = str(body.reply, 1000);
    set.repliedAt = set.reply ? new Date() : null;
  }
  if (!Object.keys(set).length) throw AppError.badRequest("Nothing to change.");
  const doc = await Complaint.findByIdAndUpdate(id, { $set: set }, { returnDocument: "after" }).select("-codeHash");
  if (!doc) throw AppError.notFound("Complaint not found.");
  return doc;
}

async function deleteComplaint(id) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid id.");
  await Complaint.findByIdAndDelete(id);
}

module.exports = { submitComplaint, statusByCode, listComplaints, setResolved, setReply, deleteComplaint };
