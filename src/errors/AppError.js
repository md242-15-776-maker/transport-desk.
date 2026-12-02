/**
 * An error whose message is SAFE to show to users. Anything that is not an AppError
 * is treated as a bug: it is logged and the client only sees a generic message.
 *
 *   throw AppError.forbidden("Only the Superadmin can remove Admins.");
 *   throw AppError.unauthorized("Incorrect ID or password.", { passwordRequired: true });
 */
class AppError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.extra = extra; // extra JSON fields merged into the response body
  }

  static badRequest(message, extra) {
    return new AppError(400, message, extra);
  }
  static unauthorized(message = "Please log in to continue.", extra) {
    return new AppError(401, message, extra);
  }
  static forbidden(message = "You do not have permission to do that.", extra) {
    return new AppError(403, message, extra);
  }
  static notFound(message = "Not found.", extra) {
    return new AppError(404, message, extra);
  }
  static tooMany(message = "Too many attempts. Please wait and try again.", extra) {
    return new AppError(429, message, extra);
  }
  static unavailable(message = "This feature is not available right now.", extra) {
    return new AppError(503, message, extra);
  }
}

module.exports = AppError;
