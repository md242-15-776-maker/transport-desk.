/**
 * Keep four original rules (transport card, ID card, respect, reporting problems), remove the other five, and add the
 * seating-arrangement rules from src/config/defaults.js.
 *
 *   npm run rules:update                 dry run: shows the rules before and after, changes nothing
 *   npm run rules:update -- --confirm    writes to the database in MONGO_URI
 *
 * Surgical: only the five ORIGINAL default rules listed below (matched word for word) are removed. Any rule the committee wrote
 * or edited stays, and a seating rule that is already there is not added twice. Only the rules are touched.
 */
const mongoose = require("mongoose");

// The five original rules that go. The other four (transport card, ID card, respect, reporting problems) stay.
const ORIGINAL_RULES = [
  "Arrive at your stoppage at least 10 minutes before the scheduled departure. Buses do not wait.",
  "Board in a queue. No pushing, and give priority to female students and anyone who needs help.",
  "Stay seated, or hold the handrails firmly if standing. Never travel on the footboard or roof.",
  "Keep the bus clean. Do not litter, eat messy food or damage the seats.",
  "Keep the aisle and doors clear. Place bags on your lap or under the seat.",
];

async function main() {
  const config = require("../src/config");
  const defaults = require("../src/config/defaults");
  const { OWNER_LABEL } = require("../src/lib/actor");
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
  const Rules = require("../src/models/Rules");

  const doc = await Rules.findOne();
  const current = doc ? doc.rulesList : [];
  // also drops the earlier Bangla-language seating rules, so they are replaced by the English ones instead of duplicated
  const oldBanglaSeating = (r) => r.startsWith("আসনবিন্যাস") || r.startsWith("সকল শিক্ষার্থীকে উপরোক্ত");
  const kept = current.filter((r) => !ORIGINAL_RULES.includes(r) && !oldBanglaSeating(r));
  const removed = current.length - kept.length;
  const added = defaults.rules.rulesList.filter((r) => !kept.includes(r));
  const next = [...kept, ...added];

  console.log(`Rules now: ${current.length}. Removing ${removed} original rule(s), adding ${added.length} seating rule(s). Result: ${next.length}.`);
  next.forEach((r, i) => console.log(`  ${i + 1}. ${r.slice(0, 70)}${r.length > 70 ? "…" : ""}`));
  if (!process.argv.includes("--confirm")) {
    console.log("\nDry run. Add --confirm to save.");
  } else if (!next.length) {
    console.log("Nothing to save (a site must keep at least one rule).");
  } else {
    await Rules.findOneAndUpdate({}, { $set: { rulesList: next, updatedBy: OWNER_LABEL } }, { upsert: true });
    console.log("\nSaved. Students see the new rules on their next visit.");
  }
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error("Failed:", e.message);
  process.exit(1);
});
