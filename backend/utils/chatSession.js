/*
 * utils/chatSession.js
 * ------------------------------------------------------------
 * Shared by routes/messages.js and routes/direct.js.
 *
 *   getOrCreateChatSession(req)  gives the key to ENCRYPT a new message.
 *   toClientMessages(rows)       DECRYPTS rows read from the database.
 *
 * A chat session starts with the first message a user sends after login and
 * ends at logout. Its key is created once, stored only in WRAPPED form, and
 * never used for any other session (the one-time key).
 */

const { generateSessionKey, wrapKey, unwrapKey, decryptText } = require("./crypto");
const chatSessionModel = require("../models/chatSessionModel");

// Returns { id, key } for the logged in user: the open chat session, or a
// brand new one with a brand new key.
async function getOrCreateChatSession(req) {
  const userId = req.session.user.id;

  // Reuse the session of this login, if it is still open.
  const existingId = req.session.chatSessionId;
  if (existingId) {
    const wrapped = await chatSessionModel.getOpenSessionKey(existingId, userId);
    if (wrapped) {
      return { id: existingId, key: unwrapKey(wrapped) };
    }
  }

  // First message after login: new random key, stored only wrapped.
  const key = generateSessionKey();
  const id = await chatSessionModel.createChatSession(userId, wrapKey(key));
  req.session.chatSessionId = id;
  return { id, key };
}

// Turn database rows into the objects sent to the browser. Each row has the
// WRAPPED key of the session it was written in. If decryption fails (the
// stored text was changed, or the key does not match) the message is
// returned with tampered: true and NO text.
function toClientMessages(rows) {
  const keyCache = new Map(); // wrapped key -> unwrapped key (saves repeated work)

  return rows.map((row) => {
    const message = {
      id: row.id,
      sender: row.sender,
      text: null,
      sent_at: row.sentAt,
      tampered: false
    };
    if (row.recipient !== undefined) {
      message.recipient = row.recipient; // direct messages only
    }

    try {
      let key = keyCache.get(row.wrappedKey);
      if (!key) {
        key = unwrapKey(row.wrappedKey);
        keyCache.set(row.wrappedKey, key);
      }
      message.text = decryptText(row.encryptedText, key);
    } catch (err) {
      message.tampered = true; // details are not sent to the browser
    }
    return message;
  });
}

module.exports = { getOrCreateChatSession, toClientMessages };
