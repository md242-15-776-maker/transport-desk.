// Gives the tests a throw-away MongoDB.
//  1. TEST_MONGO_URI (a local mongod or a CI service) is used when set. Refused unless it points at localhost,
//     so a test run can never touch the real Atlas database.
//  2. Otherwise mongodb-memory-server (set MONGOMS_SYSTEM_BINARY to use an installed mongod offline).
//  3. If neither works the tests SKIP with a clear message locally, and FAIL when CI=true (a green CI must mean tests ran).
const crypto = require("crypto");

async function startTestDb() {
  const given = process.env.TEST_MONGO_URI;
  if (given) {
    const host = (given.match(/^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/?]+)/) || [])[1] || "";
    if (!/^(localhost|127\.0\.0\.1|\[::1\]|mongo|mongodb)(:\d+)?(,|$)/.test(host)) {
      throw new Error("TEST_MONGO_URI must point at localhost (or a CI service named mongo). Refusing: tests wipe data.");
    }
    const name = "td_test_" + crypto.randomBytes(4).toString("hex");
    const uri = given.replace(/(mongodb(?:\+srv)?:\/\/[^/]+)\/?([^?]*)(\?.*)?$/, `$1/${name}$3`);
    const mongoose = require("mongoose");
    return {
      uri,
      async stop() {
        try {
          const c = await mongoose.createConnection(uri).asPromise();
          await c.dropDatabase();
          await c.close();
        } catch {
          /* best effort */
        }
      },
    };
  }
  try {
    const { MongoMemoryServer } = require("mongodb-memory-server");
    const mongod = await MongoMemoryServer.create();
    return { uri: mongod.getUri(), stop: () => mongod.stop() };
  } catch (err) {
    const msg =
      "No test database available (" + String(err.message).split("\n")[0] + ").\n" +
      "Fix: set TEST_MONGO_URI=mongodb://127.0.0.1:27017 (a local mongod) or MONGOMS_SYSTEM_BINARY=<path to mongod>.";
    if (process.env.CI === "true" || process.env.CI === "1") throw new Error(msg + "\nCI must not skip tests.");
    console.error("\n⚠  SKIPPING database tests.\n" + msg + "\n");
    process.exit(0);
  }
}

module.exports = { startTestDb };
