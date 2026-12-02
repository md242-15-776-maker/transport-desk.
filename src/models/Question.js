const mongoose = require("mongoose");

// A question from the help chat that the bot could not answer. The committee answers it in the admin panel;
// the student reads the answer by entering the same ID + name again.
const QuestionSchema = new mongoose.Schema(
  {
    studentId: { type: String, required: true, maxlength: 24, index: true },
    name: { type: String, required: true, maxlength: 80 },
    nameKey: { type: String, required: true, maxlength: 80 }, // lower-case name, used to match the student back to their questions
    question: { type: String, required: true, maxlength: 500 },
    answer: { type: String, default: "", maxlength: 1000 },
    answeredBy: { type: String, default: "", maxlength: 80 },
    answeredAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Question", QuestionSchema);
