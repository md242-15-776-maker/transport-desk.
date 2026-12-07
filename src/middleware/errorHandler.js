const AppError = require("../errors/AppError");

/** 404 for unknown API paths. The requested path is never echoed back. */
const apiNotFound = (req, res, next) => next(AppError.notFound("API route not found."));

/**
 * The single place errors become responses.
 *  - AppError          -> its own (safe) message and status
 *  - known library errors (bad JSON, too large, Mongoose validation / cast / duplicate key) -> 4xx
 *  - anything else      -> logged on the server, generic message to the client (no stack, no internals)
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message, ...err.extra });

  if (err && (err.type === "entity.parse.failed" || err instanceof SyntaxError)) return res.status(400).json({ error: "Invalid JSON." });
  if (err && err.type === "entity.too.large") return res.status(413).json({ error: "Request too large." });
  if (err && (err.name === "ValidationError" || err.name === "CastError")) return res.status(400).json({ error: "Some of the information you sent is not valid." });
  if (err && err.code === 11000) return res.status(409).json({ error: "That record already exists." });

  console.error("[error]", err && err.stack ? err.stack : err);
  require("../lib/alerts").notify("server-error", "a request failed with a server error (500). Check the logs.");
  return res.status(500).json({ error: "Something went wrong. Please try again." });
}

module.exports = { apiNotFound, errorHandler };
