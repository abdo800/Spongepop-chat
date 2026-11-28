/*
 * routes/auth.js
 * ------------------------------------------------------------
 * Signup, login and backend password strength validation.
 * Users are stored in PostgreSQL (table "users"), and passwords are stored
 * as bcrypt HASHES, never as plain text.
 *
 *   POST /api/auth/password-strength body: { password }
 *   POST /api/auth/signup            body: { username, password }
 *   POST /api/auth/login             body: { username, password }
 *
 * Same pattern as routes/messages.js:
 *   1) read values from req.body
 *   2) validate them (type, empty, length, format)
 *   3) do the work
 *   4) answer with res.status(<code>).json({ ... })
 */

const express = require("express");
const bcrypt = require("bcryptjs");
const router = express.Router();

const db = require("../db/db");
const { checkPasswordStrength } = require("../utils/passwordStrength");

// Username rules: 3 to 20 characters, only letters, digits and underscore.
// (20 is also the size of the username column in the database.)
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

// How much work bcrypt does. Higher = safer but slower. 10 is a common choice.
const SALT_ROUNDS = 10;

// A fake hash used when the username does not exist, so a login for an
// unknown user takes about the same time as a login with a wrong password.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", SALT_ROUNDS);

/* ------------------------------------------------------------------
 * POST /api/auth/password-strength
 * Body: { "password": "..." }
 * 200 -> { score, strength, feedback }
 * 400 -> { error } when password is not a string
 * ------------------------------------------------------------------ */
router.post("/password-strength", (req, res) => {
  const { password } = req.body || {};

  if (typeof password !== "string") {
    return res.status(400).json({ error: "password is required" });
  }

  res.status(200).json(checkPasswordStrength(password));
});

/* ------------------------------------------------------------------
 * POST /api/auth/signup
 * Body: { "username": "sara", "password": "Str0ng!Pass" }
 * 201 -> { user: { id, username, role } }   (never the password)
 * 400 -> invalid username or weak password
 * 409 -> username already taken
 * 500 -> database error
 * ------------------------------------------------------------------ */
router.post("/signup", async (req, res) => {
  const { username, password } = req.body || {};

  // 1) Validate the username
  if (typeof username !== "string" || username.trim() === "") {
    return res.status(400).json({ error: "username is required" });
  }
  const cleanUsername = username.trim();
  if (!USERNAME_PATTERN.test(cleanUsername)) {
    return res.status(400).json({
      error: "username must be 3-20 characters: letters, digits or underscore"
    });
  }

  // 2) Validate the password and reject weak ones
  if (typeof password !== "string" || password === "") {
    return res.status(400).json({ error: "password is required" });
  }
  const result = checkPasswordStrength(password);
  if (result.strength === "weak") {
    return res
      .status(400)
      .json({ error: "password is too weak", feedback: result.feedback });
  }

  try {
    // 3) Make sure the username is not taken (ignore upper/lower case)
    const existing = await db.query(
      "SELECT id FROM users WHERE LOWER(username) = LOWER($1)",
      [cleanUsername]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "username is already taken" });
    }

    // 4) Hash the password and save the user. The role is always "user"
    //    (it is also the default in the database).
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const insert = await db.query(
      `INSERT INTO users (username, password_hash, role)
       VALUES ($1, $2, 'user')
       RETURNING id, username, role`,
      [cleanUsername, passwordHash]
    );

    // 5) Answer WITHOUT the password or the hash
    res.status(201).json({ user: insert.rows[0] });
  } catch (err) {
    // 23505 = unique violation: two signups with the same name at once
    // (only happens if the username column has a UNIQUE constraint).
    if (err.code === "23505") {
      return res.status(409).json({ error: "username is already taken" });
    }
    console.error(err);
    res.status(500).json({ error: "database error" });
  }
});

/* ------------------------------------------------------------------
 * POST /api/auth/login
 * Body: { "username": "omar", "password": "Omar@1234" }
 * 200 -> { username, role }
 * 400 -> missing input
 * 401 -> generic "invalid username or password"
 * 500 -> database error
 * ------------------------------------------------------------------ */
router.post("/login", async (req, res) => {
  const { username, password } = req.body || {};

  // 1) Validate the input
  if (
    typeof username !== "string" || username.trim() === "" ||
    typeof password !== "string" || password === ""
  ) {
    return res.status(400).json({ error: "username and password are required" });
  }

  try {
    // 2) Find the user
    const found = await db.query(
      "SELECT username, role, password_hash FROM users WHERE username = $1",
      [username.trim()]
    );
    const user = found.rows[0]; // undefined if there is no such user

    // 3) Compare the password with the stored hash
    const passwordOk = await bcrypt.compare(
      password,
      user ? user.password_hash : DUMMY_HASH
    );

    // 4) Same generic message whether the username or the password was wrong,
    //    so attackers cannot find out which usernames exist.
    if (!user || !passwordOk) {
      return res.status(401).json({ error: "invalid username or password" });
    }

    res.status(200).json({ username: user.username, role: user.role });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "database error" });
  }
});

module.exports = router;
