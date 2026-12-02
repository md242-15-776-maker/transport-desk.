/** Bumped whenever content the AI helper reads is saved, so its cached facts refresh at once (no waiting for the cache to expire). */
let version = 0;
module.exports = { bump: () => ++version, get: () => version };
