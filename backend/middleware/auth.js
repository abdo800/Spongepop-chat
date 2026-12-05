/*
 * middleware/auth.js  (Milestone 3, Task 4)
 * ------------------------------------------------------------
 * Middleware = a function that runs BEFORE the route handler and either lets
 * the request continue (next()) or stops it with an answer.
 *
 *   requireLogin             401 unless the user is logged in
 *   requirePermission(name)  403 unless the user's role has that permission
 *
 * Use them together, login first:
 *   router.delete("/:id", requireLogin, requirePermission("delete_any_message"), handler)
 */

const { getUserPermissions } = require("../models/userModel");

// Logged in = login saved the user in the session (see routes/auth.js).
function requireLogin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: "please log in" });
  }
  next();
}

// Pure helper: does this list of permission names contain `name`?
// A missing or invalid list means "no" (false), never a crash and never "yes".
function hasPermission(list, name) {
  return Array.isArray(list) && list.includes(name);
}

// The permissions are read from the DATABASE on every request. They are not
// copied into the session or taken from the browser, so when an admin changes
// a role it applies immediately, and a forged role is worthless.
// Fail closed: if anything goes wrong, access is denied.
function requirePermission(name) {
  return async function (req, res, next) {
    try {
      if (!req.session || !req.session.user) {
        return res.status(401).json({ error: "please log in" });
      }
      const permissions = await getUserPermissions(req.session.user.id);
      if (!hasPermission(permissions, name)) {
        return res.status(403).json({ error: "you do not have permission to do this" });
      }
      next();
    } catch (err) {
      next(err); // the error handler answers 500 (or 501), and access stays denied
    }
  };
}

module.exports = { requireLogin, hasPermission, requirePermission };
