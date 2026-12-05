/*
 * utils/permissions.js
 * ------------------------------------------------------------
 * Role-Based Access Control (RBAC): which role may do what.
 *
 *   Permission          user   moderator   admin
 *   read_messages        yes      yes       yes
 *   send_message         yes      yes       yes
 *   delete_any_message   no       yes       yes
 *   manage_users         no       no        yes
 *
 * The ROLE of a user is stored in the database (users.role) and is read on
 * every request (see userModel.getUserPermissions). The table below only says
 * what each role may do. Object.freeze makes it read-only at run time.
 * To change what a role may do, edit this file and restart the server.
 */

const ROLES = Object.freeze(["user", "moderator", "admin"]);

const ROLE_PERMISSIONS = Object.freeze({
  user: Object.freeze(["read_messages", "send_message"]),
  moderator: Object.freeze(["delete_any_message", "read_messages", "send_message"]),
  admin: Object.freeze(["delete_any_message", "manage_users", "read_messages", "send_message"])
});

// The permission names of a role. An unknown role gets NO permissions
// (fail closed). Returns a copy, so callers cannot change the table.
function getPermissionsForRole(role) {
  if (!Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, role)) {
    return [];
  }
  return [...ROLE_PERMISSIONS[role]];
}

module.exports = { ROLES, ROLE_PERMISSIONS, getPermissionsForRole };
