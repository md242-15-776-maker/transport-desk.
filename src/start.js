const http = require("http");
const config = require("./config");
const { connectDatabase } = require("./config/database");
const { ensureSuperadmin, ensureCommitteePassword } = require("./services/auth.service");
const { createApp } = require("./app");

async function retryOnDuplicate(task) {
  try {
    await task();
  } catch (err) {
    if (!err || err.code !== 11000) throw err;
    await task();
  }
}

/** Connect, bootstrap the superadmin account, then listen. */
async function start(mode, port) {
  // In production a missing or weak session secret would sign everyone out at every restart (and each server would have its own): refuse to start.
  if (config.isProd && config.sessionSecret.length < 32) {
    console.error("Critical: SESSION_SECRET must be set to 32+ random characters in production (both servers need the SAME value).");
    process.exit(1);
  }
  const effective = mode || config.appMode;
  // The student server's database user cannot touch staff data (S10/S11): it never creates accounts or indexes.
  await connectDatabase({ autoIndex: effective !== "public" });
  // Both sites share one database: on a brand-new one they start at the same moment and both try to create the owner
  // account. The loser gets a "duplicate key" error, which only means the other one just did it, so it simply tries again.
  if (effective !== "public") {
    await retryOnDuplicate(ensureSuperadmin);
    await ensureCommitteePassword();
  }
  const app = createApp(mode ? { mode } : undefined);
  const listenPort = port || config.port;
  // Slow-connection attacks (slowloris): a client must send its headers within 15 s and finish the request within 30 s.
  // Node only enforces these when it checks connections, which it does every 30 s unless told otherwise.
  const server = http.createServer(
    { headersTimeout: 15 * 1000, requestTimeout: 30 * 1000, keepAliveTimeout: 5 * 1000, connectionsCheckingInterval: 5 * 1000 },
    app
  );
  server.listen(listenPort, () => console.log(`[${app.locals.mode}] server listening on port ${listenPort}`));
}

module.exports = { start, connectDatabase };
