// Committee/admin site: a SEPARATE process from the student site.
//   npm run admin   (port from ADMIN_PORT, default 5001). Deploy it as its own service / URL.
const config = require("./src/config");
const { start } = require("./src/start");

start("admin", config.adminPort).catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
