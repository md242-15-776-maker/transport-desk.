/**
 * Global Mongoose safety (S6). Required once by app.js and config/database.js.
 *  - sanitizeFilter: any `{ field: { $ne: ... } }` that came from a client becomes a literal value, so it can never act as an operator.
 *  - strictQuery: unknown fields in a filter are dropped.
 * Server-written operators (like `$in` with our own role list) must be wrapped with `trusted()`.
 */
const mongoose = require("mongoose");

mongoose.set("sanitizeFilter", true);
mongoose.set("strictQuery", true);

module.exports = { trusted: mongoose.trusted };
