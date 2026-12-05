/*
 * models/messageModel.js  (Milestone 3, Task 2)
 * ------------------------------------------------------------
 * SQL for ALL messages. One table, two kinds:
 *   group chat     recipient_id IS NULL
 *   one-to-one     recipient_id = the other user
 * Every group query below says "recipient_id IS NULL", so private messages
 * can never appear in the group chat, and a moderator can never delete one.
 *
 * The text is already encrypted when it arrives here, and stays encrypted
 * when it leaves: the model never sees plain text.
 */

const db = require("../db/db");

// Save one encrypted GROUP message. The DATABASE sets the id and the time
// (sent_at defaults to NOW()), so a client cannot fake them.
// Returns { id, sentAt }.
async function saveMessage({ chatSessionId, senderId, encryptedText }) {
  const result = await db.query(
    `INSERT INTO messages (sender_id, chat_session_id, encrypted_text)
     VALUES ($1, $2, $3)
     RETURNING id, sent_at AS "sentAt"`,
    [senderId, chatSessionId, encryptedText]
  );
  return result.rows[0];
}

// Group messages oldest first, each with the wrapped key of its chat session.
//   afterId = 0 -> the LAST `limit` messages (the first page load)
//   afterId > 0 -> messages newer than that id (the 3-second polling)
async function getMessages({ afterId, limit }) {
  const columns = `m.id, m.sent_at AS "sentAt", u.username AS sender,
                   m.encrypted_text AS "encryptedText", cs.wrapped_key AS "wrappedKey"`;
  const joins = `JOIN users u          ON u.id  = m.sender_id
                 JOIN chat_sessions cs ON cs.id = m.chat_session_id`;

  let result;
  if (afterId > 0) {
    result = await db.query(
      `SELECT ${columns} FROM messages m ${joins}
        WHERE m.recipient_id IS NULL AND m.id > $1
        ORDER BY m.id ASC
        LIMIT $2`,
      [afterId, limit]
    );
  } else {
    result = await db.query(
      `SELECT * FROM (
         SELECT ${columns} FROM messages m ${joins}
          WHERE m.recipient_id IS NULL
          ORDER BY m.id DESC
          LIMIT $1
       ) AS newest
        ORDER BY id ASC`,
      [limit]
    );
  }
  return result.rows;
}

// Hard delete of a GROUP message (the row is removed for good).
// Returns true if it existed. A private message id never matches.
async function deleteMessage(messageId) {
  const result = await db.query(
    "DELETE FROM messages WHERE id = $1 AND recipient_id IS NULL",
    [messageId]
  );
  return result.rowCount > 0;
}

// Save one encrypted PRIVATE message. Returns { id, sentAt }.
async function saveDirectMessage({ chatSessionId, senderId, recipientId, encryptedText }) {
  const result = await db.query(
    `INSERT INTO messages (sender_id, recipient_id, chat_session_id, encrypted_text)
     VALUES ($1, $2, $3, $4)
     RETURNING id, sent_at AS "sentAt"`,
    [senderId, recipientId, chatSessionId, encryptedText]
  );
  return result.rows[0];
}

// The private conversation between two users, in BOTH directions, oldest
// first. Same afterId / limit rules as getMessages.
async function getDirectMessages({ userId, otherId, afterId, limit }) {
  const columns = `m.id, m.sent_at AS "sentAt", s.username AS sender, r.username AS recipient,
                   m.encrypted_text AS "encryptedText", cs.wrapped_key AS "wrappedKey"`;
  const joins = `JOIN users s          ON s.id  = m.sender_id
                 JOIN users r          ON r.id  = m.recipient_id
                 JOIN chat_sessions cs ON cs.id = m.chat_session_id`;
  const pair = `((m.sender_id = $1 AND m.recipient_id = $2)
              OR (m.sender_id = $2 AND m.recipient_id = $1))`;

  let result;
  if (afterId > 0) {
    result = await db.query(
      `SELECT ${columns} FROM messages m ${joins}
        WHERE ${pair} AND m.id > $3
        ORDER BY m.id ASC
        LIMIT $4`,
      [userId, otherId, afterId, limit]
    );
  } else {
    result = await db.query(
      `SELECT * FROM (
         SELECT ${columns} FROM messages m ${joins}
          WHERE ${pair}
          ORDER BY m.id DESC
          LIMIT $3
       ) AS newest
        ORDER BY id ASC`,
      [userId, otherId, limit]
    );
  }
  return result.rows;
}

module.exports = {
  saveMessage, getMessages, deleteMessage,
  saveDirectMessage, getDirectMessages
};
