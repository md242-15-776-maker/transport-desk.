const mongoose = require("mongoose");
const config = require("./index");

/**
 * Connect to MongoDB. In development, if no database is reachable we start a throw-away
 * in-memory one. In production we never fall back: we exit instead of silently losing data.
 */
async function connectDatabase() {
  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 4000 });
    console.log("Connected to MongoDB.");
  } catch (err) {
    if (config.isProd) {
      console.error("Critical: could not connect to MongoDB:", err.message);
      process.exit(1);
    }
    console.log("No database reachable. Starting an in-memory MongoDB (development only)...");
    const { MongoMemoryServer } = require("mongodb-memory-server");
    const memory = await MongoMemoryServer.create();
    await mongoose.connect(memory.getUri());
    console.log("Connected to the in-memory MongoDB.");
  }
}

module.exports = { connectDatabase };
