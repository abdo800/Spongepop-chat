/*
 * routes/users.js
 * ------------------------------------------------------------
 * GET /api/users  ->  200 { count, users: [ { username, role } ] }
 *
 * Gives the chat page the list of registered users for the sidebar.
 * Login is required. Only the username and the role are sent: never the
 * hash, the id or the join date (the admin panel has its own endpoint).
 */

const express = require("express");
const router = express.Router();

const { requireLogin } = require("../middleware/auth");
const userModel = require("../models/userModel");

router.get("/", requireLogin, async (req, res, next) => {
  try {
    const all = await userModel.listUsers();
    const users = all.map(({ username, role }) => ({ username, role }));
    res.status(200).json({ count: users.length, users });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
