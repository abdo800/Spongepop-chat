/*
 * routes/auth.js
 * ------------------------------------------------------------
 *   POST /api/auth/password-strength  body: { password }
 *   POST /api/auth/signup             body: { username, password }
 *   POST /api/auth/login              body: { username, password }
 *   POST /api/auth/logout             (logged in)
 *   GET  /api/auth/me                 (logged in)
 *
 * Passwords are stored as bcrypt HASHES. After login the server remembers
 * the user in a login session; the browser only keeps a random id in the
 * cookie "sid" (see server.js).
 */

const express = require("express");
const bcrypt = require("bcryptjs");
const router = express.Router();

const { checkPasswordStrength } = require("../utils/passwordStrength");
const { requireLogin } = require("../middleware/auth");
const userModel = require("../models/userModel");
const chatSessionModel = require("../models/chatSessionModel");

// Username rules: 3 to 20 characters, only letters, digits and underscore.
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

// bcrypt work factor. Every +1 doubles the time: 12 is slow enough to make
// guessing expensive, and still fast enough for a login.
const SALT_ROUNDS = 12;

// A hash of a password nobody knows. When the username does not exist we
// still compare against it, so "unknown user" and "wrong password" take about
// the same time (attackers cannot tell them apart by timing).
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", SALT_ROUNDS);

/* ------------------------------------------------------------------
 * POST /api/auth/password-strength -> 200 { score, strength, feedback }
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
 * 201 { user: { id, username, role } }   never the password or the hash
 * 400 invalid username or weak password, 409 username taken
 * ------------------------------------------------------------------ */
router.post("/signup", async (req, res, next) => {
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
  const strength = checkPasswordStrength(password);
  if (strength.strength === "weak") {
    return res
      .status(400)
      .json({ error: "password is too weak", feedback: strength.feedback });
  }

  try {
    // 3) 409 if the username exists (upper/lower case ignored)
    if (await userModel.isUsernameTaken(cleanUsername)) {
      return res.status(409).json({ error: "username is already taken" });
    }

    // 4) Hash (bcrypt adds a random salt itself) and save. Role = "user".
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await userModel.createUser(cleanUsername, passwordHash);

    // 5) Answer WITHOUT the hash
    res.status(201).json({ user });
  } catch (err) {
    // 23505 = unique violation: two signups with the same name at once
    if (err.code === "23505") {
      return res.status(409).json({ error: "username is already taken" });
    }
    next(err);
  }
});

/* ------------------------------------------------------------------
 * POST /api/auth/login
 * 200 { id, username, role }, 400 missing input,
 * 401 "invalid username or password" (same text for both cases)
 * ------------------------------------------------------------------ */
router.post("/login", async (req, res, next) => {
  const { username, password } = req.body || {};

  if (
    typeof username !== "string" || username.trim() === "" ||
    typeof password !== "string" || password === ""
  ) {
    return res.status(400).json({ error: "username and password are required" });
  }

  try {
    const user = await userModel.findUserByUsername(username.trim());

    const passwordOk = await bcrypt.compare(
      password,
      user ? user.passwordHash : DUMMY_HASH
    );

    if (!user || !passwordOk) {
      return res.status(401).json({ error: "invalid username or password" });
    }

    // Start a NEW session id at login. If an attacker planted an old session
    // id in the browser (session fixation), it is useless after this.
    req.session.regenerate((err) => {
      if (err) return next(err);
      const { id, username: name, role } = user;
      req.session.user = { id, username: name, role };
      res.status(200).json({ id, username: name, role });
    });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------
 * POST /api/auth/logout
 * Ends the chat session (its key is never used again) and destroys the
 * login session.
 * ------------------------------------------------------------------ */
router.post("/logout", requireLogin, async (req, res, next) => {
  try {
    if (req.session.chatSessionId) {
      await chatSessionModel.endChatSession(req.session.chatSessionId);
    }
  } catch (err) {
    return next(err);
  }

  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie("sid");
    res.status(200).json({ loggedOut: true });
  });
});

/* ------------------------------------------------------------------
 * GET /api/auth/me
 * 200 { id, username, role, permissions } so the page can show or hide
 * buttons. (Hiding a button is NOT security: the server checks every request.)
 * The role comes from the database, so a role change shows up at once.
 * ------------------------------------------------------------------ */
router.get("/me", requireLogin, async (req, res, next) => {
  try {
    const user = await userModel.findUserById(req.session.user.id);
    if (!user) {
      // The account was deleted while the session was still open.
      return req.session.destroy(() => {
        res.clearCookie("sid");
        res.status(401).json({ error: "please log in" });
      });
    }
    const permissions = await userModel.getUserPermissions(user.id);
    res.status(200).json({ ...user, permissions });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
