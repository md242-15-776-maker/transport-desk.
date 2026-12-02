/** Anonymous complaint box. Nothing identifying the sender is ever stored. */
const Complaint = require("../models/Complaint");
const AppError = require("../errors/AppError");
const { COMPLAINT_CATEGORIES } = require("../config/constants");
const { str, isObjectId } = require("../lib/validate");

const MAX_COMPLAINTS = 20000; // the committee must clear the inbox before more arrive

async function submitComplaint(body = {}) {
  if (body.website) return; // honeypot: real people never fill this hidden field, so bots are dropped silently
  const message = str(body.message, 2000);
  if (message.length < 10) throw AppError.badRequest("Please describe the problem in at least 10 characters.");
  const category = COMPLAINT_CATEGORIES.includes(body.category) ? body.category : "other";
  // Bot defence: the same text again is spam (the sender still sees "thank you"), and the inbox has a ceiling.
  if (await Complaint.exists({ message })) return;
  if ((await Complaint.estimatedDocumentCount()) >= MAX_COMPLAINTS) throw AppError.tooMany("The complaint box is full right now. Please try again later or contact the committee.");
  await Complaint.create({ message, category });
}

const listComplaints = () => Complaint.find().sort({ createdAt: -1 }).limit(200);

async function setResolved(id, resolved) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid id.");
  return Complaint.findByIdAndUpdate(id, { $set: { resolved: resolved === true } }, { returnDocument: "after" });
}

async function deleteComplaint(id) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid id.");
  await Complaint.findByIdAndDelete(id);
}

module.exports = { submitComplaint, listComplaints, setResolved, deleteComplaint };
