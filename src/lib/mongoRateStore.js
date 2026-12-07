/**
 * Rate-limit counters kept in MongoDB (S12), for when Render runs more than one copy of a server. Used when RATE_STORE=mongo.
 * One atomic upsert per request; expired windows restart at 1; MongoDB's TTL index deletes old counters by itself.
 */
const mongoose = require("mongoose");
const { trusted } = require("./mongooseSetup");

const schema = new mongoose.Schema({ _id: String, hits: Number, resetAt: { type: Date, index: { expires: 0 } } }, { versionKey: false, collection: "ratelimits" });
const Counter = mongoose.models.RateCounter || mongoose.model("RateCounter", schema);

class MongoRateStore {
  constructor(prefix) {
    this.prefix = prefix;
    this.localKeys = false; // shared between processes
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  key(k) {
    return `${this.prefix}:${k}`;
  }

  async increment(key) {
    const now = new Date();
    const fresh = new Date(now.getTime() + this.windowMs);
    const doc = await Counter.findOneAndUpdate(
      { _id: this.key(key) },
      [
        {
          $set: {
            hits: { $cond: [{ $gt: ["$resetAt", now] }, { $add: [{ $ifNull: ["$hits", 0] }, 1] }, 1] },
            resetAt: { $cond: [{ $gt: ["$resetAt", now] }, "$resetAt", fresh] },
          },
        },
      ],
      { upsert: true, returnDocument: "after", updatePipeline: true }
    );
    return { totalHits: doc.hits, resetTime: doc.resetAt };
  }

  async decrement(key) {
    await Counter.updateOne({ _id: this.key(key), hits: trusted({ $gt: 0 }) }, { $inc: { hits: -1 } });
  }

  async resetKey(key) {
    await Counter.deleteOne({ _id: this.key(key) });
  }
}

module.exports = { MongoRateStore, Counter };
