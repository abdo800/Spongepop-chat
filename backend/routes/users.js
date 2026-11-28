/*
 * routes/users.js
 * ------------------------------------------------------------
 * GET /api/users  ->  200 { count, users: [ { username, role } ] }
 *
 * Gives the chat page the list of registered users for the sidebar.
 * Only the username and the role are sent. Never send the password hash
 * (or anything else the page does not need).
 */

const express = require("express");
const router = express.Router();

const db = require("../db/db");

router.get("/", async (req, res) => {
  try {
    // No user input here, so there is nothing to put in the SQL text.
    const result = await db.query(
      "SELECT username, role FROM users ORDER BY username ASC"
    );

    res.status(200).json({ count: result.rows.length, users: result.rows });
  } catch (err) {
    console.error(err); // details stay on the server
    res.status(500).json({ error: "database error" });
  }
});

module.exports = router;
