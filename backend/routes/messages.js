/*
 * routes/messages.js
 * ------------------------------------------------------------
 * The GROUP chat endpoints.
 *
 *   GET    /api/messages?after=0&limit=50   permission: read_messages
 *   POST   /api/messages                    permission: send_message
 *   DELETE /api/messages/:id                permission: delete_any_message
 *
 * All three answer 401 when not logged in and 403 without the permission.
 *
 * Two big differences from Stage 2:
 *   - The sender comes from the LOGIN SESSION, never from the request body,
 *     so nobody can send { "sender": "admin" } and pretend to be admin.
 *   - Messages are ENCRYPTED before they are saved and decrypted only for
 *     users who have read_messages.
 */

const express = require("express");
const router = express.Router();

const { requireLogin, requirePermission } = require("../middleware/auth");
const { encryptText } = require("../utils/crypto");
const { parsePaging } = require("../utils/paging");
const { getOrCreateChatSession, toClientMessages } = require("../utils/chatSession");
const messageModel = require("../models/messageModel");

const MAX_MESSAGE_LENGTH = 500;

/* ------------------------------------------------------------------
 * GET /api/messages?after=0&limit=50
 * 200 { count, messages: [ { id, sender, text, sent_at, tampered } ] }
 * 400 invalid after or limit
 * ------------------------------------------------------------------ */
router.get("/", requireLogin, requirePermission("read_messages"), async (req, res, next) => {
  const paging = parsePaging(req.query);
  if (paging.error) {
    return res.status(400).json({ error: paging.error });
  }

  try {
    const rows = await messageModel.getMessages(paging);
    const messages = toClientMessages(rows);
    res.status(200).json({ count: messages.length, messages });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------
 * POST /api/messages    body: { "text": "Hello!" }
 * 201 { message }, 400 invalid text
 * ------------------------------------------------------------------ */
router.post("/", requireLogin, requirePermission("send_message"), async (req, res, next) => {
  const { text } = req.body || {};

  // Validate on the SERVER: frontend checks can be bypassed with curl.
  if (typeof text !== "string" || text.trim() === "") {
    return res.status(400).json({ error: "text is required" });
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    return res
      .status(400)
      .json({ error: `text must be at most ${MAX_MESSAGE_LENGTH} characters` });
  }

  try {
    const sender = req.session.user;
    const clean = text.trim();

    // The key of the current chat session (a new one after each login).
    const chatSession = await getOrCreateChatSession(req);
    const saved = await messageModel.saveMessage({
      chatSessionId: chatSession.id,
      senderId: sender.id,
      encryptedText: encryptText(clean, chatSession.key)
    });

    res.status(201).json({
      message: {
        id: saved.id,
        sender: sender.username,
        text: clean,
        sent_at: saved.sentAt,
        tampered: false
      }
    });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------
 * DELETE /api/messages/:id
 * 200 { deleted: id }, 400 invalid id, 404 no such message
 *
 * Design choice: HARD delete. The row is removed from the database for good.
 * A soft delete (a "deleted" flag) would keep the evidence for audits, but
 * it would also keep the encrypted text of something that was removed.
 * ------------------------------------------------------------------ */
router.delete("/:id", requireLogin, requirePermission("delete_any_message"), async (req, res, next) => {
  // The id comes from the URL: it must be a positive whole number.
  if (!/^[0-9]+$/.test(req.params.id)) {
    return res.status(400).json({ error: "invalid message id" });
  }
  const id = Number(req.params.id);
  // 2147483647 is the biggest value of the database's integer id column
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
    return res.status(400).json({ error: "invalid message id" });
  }

  try {
    const found = await messageModel.deleteMessage(id);
    if (!found) {
      return res.status(404).json({ error: "message not found" });
    }
    res.status(200).json({ deleted: id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
