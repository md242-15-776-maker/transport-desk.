/** Wrap an async route handler so any thrown error reaches the central error handler. */
module.exports = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
