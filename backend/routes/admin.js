/*
 * routes/admin.js  (Milestone 3, Task 4)
 * ------------------------------------------------------------
 *   GET   /api/admin/users            list users with their roles
 *   PATCH /api/admin/users/:id/role   body: { role }
 *
 * Both need the permission manage_users (only the admin role has it).
 */

const express = require("express");
const router = express.Router();

const { requireLogin, requirePermission } = require("../middleware/auth");
const userModel = require("../models/userModel");
const { ROLES } = require("../utils/permissions");

// Every request on this router needs a login AND manage_users.
router.use(requireLogin, requirePermission("manage_users"));


/* GET /api/admin/users -> 200 { count, users: [ { id, username, role, createdAt } ] } */
router.get("/users", async (req, res, next) => {
  try {
    const users = await userModel.listUsers();
    res.status(200).json({ count: users.length, users });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------
 * PATCH /api/admin/users/:id/role     body: { "role": "moderator" }
 * 200 { user }, 400 invalid id / unknown role / own role, 404 no such user
 * ------------------------------------------------------------------ */
router.patch("/users/:id/role", async (req, res, next) => {
  if (!/^[0-9]+$/.test(req.params.id)) {
    return res.status(400).json({ error: "invalid user id" });
  }
  const userId = Number(req.params.id);
  // 2147483647 is the biggest value of the database's integer id column
  if (!Number.isSafeInteger(userId) || userId <= 0 || userId > 2147483647) {
    return res.status(400).json({ error: "invalid user id" });
  }

  const { role } = req.body || {};
  if (typeof role !== "string" || !ROLES.includes(role)) {
    return res.status(400).json({ error: "role must be user, moderator or admin" });
  }

  // An admin cannot change their OWN role. Otherwise the last admin could
  // demote themselves and nobody would be able to manage users any more.
  if (userId === req.session.user.id) {
    return res.status(400).json({ error: "you cannot change your own role" });
  }

  try {
    const user = await userModel.updateUserRole(userId, role);
    if (!user) {
      return res.status(404).json({ error: "user not found" });
    }
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
