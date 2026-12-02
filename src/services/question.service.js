/** Help-chat questions: students ask (no password; ID + name like everywhere else), the committee answers. */
const Question = require("../models/Question");
const AppError = require("../errors/AppError");
const { str, isId, isObjectId } = require("../lib/validate");
const { attribution } = require("../lib/actor");

const MAX_OPEN_PER_STUDENT = 5;
const MAX_PER_STUDENT = 40;
const MAX_TOTAL = 20000; // whole collection: the committee must clear the inbox before more arrive

const nameKey = (name) => name.toLowerCase().replace(/\s+/g, " ");

function who(body = {}) {
  if (!isId(body.studentId)) throw AppError.badRequest("Please enter a valid Student ID.");
  const name = str(body.name, 80);
  if (name.length < 2) throw AppError.badRequest("Please enter your name.");
  return { studentId: body.studentId.trim(), name, nameKey: nameKey(name) };
}

async function askQuestion(body = {}) {
  const identity = who(body);
  const question = str(body.question, 500);
  if (question.length < 5) throw AppError.badRequest("Please write your question (at least 5 characters).");
  if ((await Question.estimatedDocumentCount()) >= MAX_TOTAL) throw AppError.tooMany("The question box is full right now. Please try again later.");
  const [open, total] = await Promise.all([
    Question.countDocuments({ studentId: identity.studentId, answer: "" }),
    Question.countDocuments({ studentId: identity.studentId }),
  ]);
  if (open >= MAX_OPEN_PER_STUDENT) throw AppError.tooMany("You already have several unanswered questions. Please wait for the committee to reply.");
  if (total >= MAX_PER_STUDENT) throw AppError.tooMany("You have reached the question limit.");
  await Question.create({ ...identity, question });
}

/** A student's own questions. Only the whitelisted fields leave the server. */
async function myQuestions(body = {}) {
  const { studentId, nameKey: key } = who(body);
  const rows = await Question.find({ studentId, nameKey: key }).sort({ createdAt: -1 }).limit(MAX_PER_STUDENT).lean();
  return rows.map((q) => ({ question: q.question, answer: q.answer, createdAt: q.createdAt, answeredAt: q.answeredAt }));
}

const listQuestions = () => Question.find().sort({ createdAt: -1 }).limit(300);

async function answerQuestion(editor, id, text) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid id.");
  const answer = str(text, 1000);
  if (!answer) throw AppError.badRequest("Write an answer first.");
  const updated = await Question.findByIdAndUpdate(id, { $set: { answer, answeredBy: attribution(editor), answeredAt: new Date() } }, { returnDocument: "after" });
  if (!updated) throw AppError.notFound("Question not found.");
  return updated;
}

async function deleteQuestion(id) {
  if (!isObjectId(id)) throw AppError.badRequest("Invalid id.");
  await Question.findByIdAndDelete(id);
}


module.exports = { askQuestion, myQuestions, listQuestions, answerQuestion, deleteQuestion };
