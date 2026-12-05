/*
 * utils/errors.js
 * ------------------------------------------------------------
 * Helpers for code that is not written yet ("TODO" functions).
 * A TODO function calls notImplemented("name"). It throws an error that the
 * error handler in server.js turns into  501 Not Implemented  instead of
 * crashing the server. Because the check fails, protected routes stay
 * CLOSED (fail closed): missing security code never lets anybody in.
 *
 * All the TODO functions of Milestone 3 are written now, so nothing calls
 * this at the moment. It is kept for any new feature you add later.
 */

class NotImplementedError extends Error {
  constructor(name) {
    super(`${name} is not implemented yet`);
    this.name = "NotImplementedError";
    this.status = 501;
  }
}

function notImplemented(name) {
  throw new NotImplementedError(name);
}

module.exports = { NotImplementedError, notImplemented };
