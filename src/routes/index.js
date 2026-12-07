/**
 * The API, versioned. Mounted at /api/v1 and (for backward compatibility) at /api.
 * To add a feature: model -> service -> *.routes.js -> mount below.
 * Remember: new endpoints stay invisible on the public server until added to middleware/publicGate.js.
 */
const express = require("express");
const config = require("../config");
const { apiLimiter } = require("../middleware/rateLimiters");
const { noStore } = require("../middleware/security");
const { publicGate } = require("../middleware/publicGate");
const { maintenanceGate } = require("../lib/maintenance");
const { botGuard } = require("../middleware/botGuard");
const { auditWrites } = require("../middleware/audit");
const { apiNotFound } = require("../middleware/errorHandler");

function buildApiRouter(mode) {
  const api = express.Router();
  api.use(apiLimiter(mode), noStore, botGuard, auditWrites);
  api.get("/mode", (req, res) => res.json({ mode, adminUrl: config.adminUrl }));
  if (mode === "public") api.use(publicGate, maintenanceGate);

  api.use("/", require("./routine.routes"));
  api.use("/auth", require("./auth.routes"));
  api.use("/notices", require("./notices.routes"));
  api.use("/schedule", require("./schedule.routes"));
  api.use("/routemaps", require("./routemaps.routes"));
  api.use("/rules", require("./rules.routes"));
  api.use("/groups", require("./groups.routes"));
  api.use("/complaints", require("./complaints.routes"));
  api.use("/media", require("./media.routes"));
  api.use("/questions", require("./questions.routes"));
  api.use("/ask", require("./ai.routes"));
  api.use("/knowledge", require("./knowledge.routes"));
  api.use("/admin", require("./admin.routes"));
  api.use("/csp-report", require("./csp.routes"));

  api.use(apiNotFound);
  return api;
}

module.exports = { buildApiRouter };
