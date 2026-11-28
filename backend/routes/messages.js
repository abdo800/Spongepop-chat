/*
 * routes/messages.js
 * ------------------------------------------------------------
 * The TWO REST API endpoints for the chat. These are FULLY IMPLEMENTED for you.
 * Read them carefully: use them as a model for the endpoints you write yourself.
 *
 *   GET  /api/messages   -> return the chat history (dummy data)
 *   POST /api/messages   -> add a new message to the chat history
 *
 * REST reminder:
 *   - The URL names the RESOURCE (messages).
 *   - The HTTP METHOD says what to do with it (GET = read, POST = create).
 *   - The server answers with JSON and a meaningful STATUS CODE
 *     (200 OK, 201 Created, 400 Bad Request, 404 Not Found, 500 Server Error).
 */

const express = require("express");
const router = express.Router();

// Milestone 3: the dummy data is replaced by PostgreSQL queries.
const db = require("../db/db");

const MAX_MESSAGE_LENGTH = 500;

/* ------------------------------------------------------------------
 * Endpoint 1: GET /api/messages
 * Returns all messages, oldest first.
 * Optional query string: /api/messages?limit=20  (returns the last 20)
 *
 * Example response (200):
 *   { "count": 3, "messages": [ { "id": 1, "sender": "admin", ... } ] }
 * ------------------------------------------------------------------ */
router.get("/", async (req, res) => {
  // Validate the optional "limit" query parameter (never trust user input).
  let limit = null;
  if (req.query.limit !== undefined) {
    limit = Number(req.query.limit);
    if (!Number.isSafeInteger(limit) || limit <= 0) {
      return res.status(400).json({ error: "limit must be a positive whole number" });
    }
  }

  try {
    // JOIN gives us the sender's username (messages only store sender_id).
    // $1 is a parameter: the value is sent separately from the SQL text.
    let result;
    if (limit === null) {
      result = await db.query(
        `SELECT m.id, u.username AS sender, m.text, m.sent_at
           FROM messages m
           JOIN users u ON u.id = m.sender_id
          ORDER BY m.sent_at ASC, m.id ASC`
      );
    } else {
      // Take the LAST n messages (newest first), then put them back oldest first.
      result = await db.query(
        `SELECT * FROM (
           SELECT m.id, u.username AS sender, m.text, m.sent_at
             FROM messages m
             JOIN users u ON u.id = m.sender_id
            ORDER BY m.sent_at DESC, m.id DESC
            LIMIT $1
         ) AS last_messages
          ORDER BY sent_at ASC, id ASC`,
        [limit]
      );
    }

    res.status(200).json({ count: result.rows.length, messages: result.rows });
  } catch (err) {
    console.error(err); // details stay on the server
    res.status(500).json({ error: "database error" });
  }
});

/* ------------------------------------------------------------------
 * Endpoint 2: POST /api/messages
 * Body (JSON):  { "sender": "omar", "text": "Hello!" }
 *
 * Responses:
 *   201 Created     -> { "message": { id, sender, text, sent_at } }
 *   400 Bad Request -> { "error": "..." }   (invalid input)
 *   404 Not Found   -> { "error": "..." }   (sender is not a known user)
 * ------------------------------------------------------------------ */
router.post("/", async (req, res) => {
  const { sender, text } = req.body || {};

  // 1) Input validation: check type, emptiness and length on the SERVER.
  //    Frontend checks can be bypassed (e.g. with Postman or curl), so the
  //    backend must always validate again.
  if (typeof sender !== "string" || sender.trim() === "") {
    return res.status(400).json({ error: "sender is required" });
  }
  if (typeof text !== "string" || text.trim() === "") {
    return res.status(400).json({ error: "text is required" });
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    return res
      .status(400)
      .json({ error: `text must be at most ${MAX_MESSAGE_LENGTH} characters` });
  }

  try {
    // 2) Make sure the sender is a real user.
    const userResult = await db.query(
      "SELECT id, username FROM users WHERE username = $1",
      [sender.trim()]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: "unknown sender" });
    }
    const user = userResult.rows[0];

    // 3) Save the message. The DATABASE sets the id and the time (sent_at
    //    defaults to now()), not the client, so a user cannot fake them.
    const insertResult = await db.query(
      "INSERT INTO messages (sender_id, text) VALUES ($1, $2) RETURNING id, text, sent_at",
      [user.id, text.trim()]
    );
    const saved = insertResult.rows[0];

    res.status(201).json({
      message: { id: saved.id, sender: user.username, text: saved.text, sent_at: saved.sent_at }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "database error" });
  }
});

module.exports = router;
