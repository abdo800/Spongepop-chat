/*
 * models/userModel.js  (Milestone 3, Task 2)
 * ------------------------------------------------------------
 * All SQL about users and their roles. Routes never write SQL: they
 * call these functions. Values always go in $1, $2 placeholders, never glued
 * into the SQL text (prevents SQL injection).
 */

const db = require("../db/db");
const { getPermissionsForRole } = require("../utils/permissions");

// For login. Returns { id, username, passwordHash, role } or null.
async function findUserByUsername(username) {
  const result = await db.query(
    `SELECT id, username, password_hash AS "passwordHash", role
       FROM users
      WHERE username = $1`,
    [username]
  );
  return result.rows[0] || null;
}

// Same, by id (used by GET /api/auth/me). The hash is NOT selected.
async function findUserById(id) {
  const result = await db.query(
    `SELECT id, username, role
       FROM users
      WHERE id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

// True if the name is taken, ignoring upper/lower case.
async function isUsernameTaken(username) {
  const result = await db.query(
    "SELECT 1 FROM users WHERE LOWER(username) = LOWER($1)",
    [username]
  );
  return result.rows.length > 0;
}

// New users always get the role "user". Returns { id, username, role }.
async function createUser(username, passwordHash) {
  const result = await db.query(
    `INSERT INTO users (username, password_hash)
     VALUES ($1, $2)
     RETURNING id, username, role`, // the column default makes the role "user"
    [username, passwordHash]
  );
  return result.rows[0];
}

// The permission names of the user's role, e.g. ["read_messages", "send_message"].
// The ROLE is read from the database every time (so a role change applies at
// once); what each role may do is in utils/permissions.js.
async function getUserPermissions(userId) {
  const result = await db.query("SELECT role FROM users WHERE id = $1", [userId]);
  if (!result.rows[0]) {
    return []; // unknown user: no permissions
  }
  return getPermissionsForRole(result.rows[0].role);
}

// All users WITHOUT their hashes, for the admin panel and the chat sidebar.
async function listUsers() {
  const result = await db.query(
    `SELECT id, username, role, created_at AS "createdAt"
       FROM users
      ORDER BY username ASC`
  );
  return result.rows;
}

// Change a user's role. Returns { id, username, role }, or null if the user
// does not exist. (The database CHECK refuses any role that is not one of the
// three allowed values, and routes/admin.js validates it first.)
async function updateUserRole(userId, roleName) {
  const result = await db.query(
    `UPDATE users SET role = $2 WHERE id = $1 RETURNING id, username, role`,
    [userId, roleName]
  );
  return result.rows[0] || null;
}

module.exports = {
  findUserByUsername,
  findUserById,
  isUsernameTaken,
  createUser,
  getUserPermissions,
  listUsers,
  updateUserRole
};
