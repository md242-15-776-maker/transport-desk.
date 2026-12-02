const AppError = require("../errors/AppError");

/**
 * The PUBLIC (student) server only knows these endpoints. Everything else, including every
 * staff route, answers 404 as if it did not exist. Paths are relative to the API router.
 *
 * RULE: never add a staff or write route here. New endpoints stay hidden from the public site until listed.
 */
const PUBLIC_ALLOW = [
  ["GET", /^\/(mode|notices|schedule|routemaps|rules|groups|demand)\/?$/],
  ["GET", /^\/auth\/(committee|me)\/?$/],
  ["GET", /^\/media\/[0-9a-f]{24}\/?$/], // pictures staff uploaded (read only)
  ["POST", /^\/(routine|complaints|ask)\/?$/],
  ["POST", /^\/auth\/(login|logout)\/?$/],
];

const publicGate = (req, res, next) =>
  PUBLIC_ALLOW.some(([method, pattern]) => method === req.method && pattern.test(req.path)) ? next() : next(AppError.notFound("API route not found."));

module.exports = { publicGate, PUBLIC_ALLOW };
