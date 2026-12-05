/*
 * models/chatSessionModel.js  (Milestone 3, Task 2)
 * ------------------------------------------------------------
 * SQL for chat sessions. Only the WRAPPED key is ever stored.
 */

const db = require("../db/db");

// Save a new chat session and return its id.
async function createChatSession(userId, wrappedKey) {
  const result = await db.query(
    "INSERT INTO chat_sessions (user_id, wrapped_key) VALUES ($1, $2) RETURNING id",
    [userId, wrappedKey]
  );
  return result.rows[0].id;
}

// Save the end time. After this the key is never used again for new messages.
async function endChatSession(sessionId) {
  await db.query(
    "UPDATE chat_sessions SET ended_at = NOW() WHERE id = $1 AND ended_at IS NULL",
    [sessionId]
  );
}

// The wrapped key of an OPEN session that belongs to this user, or null.
// (The user id check means a session id alone is never enough.)
async function getOpenSessionKey(sessionId, userId) {
  const result = await db.query(
    `SELECT wrapped_key AS "wrappedKey"
       FROM chat_sessions
      WHERE id = $1 AND user_id = $2 AND ended_at IS NULL`,
    [sessionId, userId]
  );
  return result.rows[0] ? result.rows[0].wrappedKey : null;
}

module.exports = { createChatSession, endChatSession, getOpenSessionKey };
