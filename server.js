// Student (public) site entry point:  npm start
// The committee site has its own entry point:  npm run admin  (admin-server.js)
const { createApp } = require("./src/app");
const { start, connectDatabase } = require("./src/start");

if (require.main === module) {
  start().catch((err) => {
    console.error("Fatal startup error:", err);
    process.exit(1);
  });
}

module.exports = { createApp, connectDatabase, start };
