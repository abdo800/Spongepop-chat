/*
 * routes/direct.js
 * ------------------------------------------------------------
 * One-to-one (direct) chat. Same rules as the group chat:
 *
 *   GET  /api/direct?with=mariam&after=0&limit=50   permission: read_messages
 *   POST /api/direct   body: { recipient, text }    permission: send_message
 *
 * - The user is always the LOGGED IN user (from the session). A user can only
 *   read conversations they are part of, because the query is built from the
 *   session user's id and nothing else.
 * - Messages are encrypted with the sender's chat session key, like the group chat.
 *
 * Errors: 400 invalid input, 401 not logged in, 403 no permission,
 *         404 unknown user.
 */

const express = require("express");
const router = express.Router();

const { requireLogin, requirePermission } = require("../middleware/auth");
const { encryptText } = require("../utils/crypto");
const { parsePaging } = require("../utils/paging");
const { getOrCreateChatSession, toClientMessages } = require("../utils/chatSession");
const userModel = require("../models/userModel");
const messageModel = require("../models/messageModel");

const MAX_MESSAGE_LENGTH = 500;

/* ------------------------------------------------------------------
 * GET /api/direct?with=mariam&after=0&limit=50
 * 200 { count, messages: [ { id, sender, recipient, text, sent_at, tampered } ] }
 * ------------------------------------------------------------------ */
router.get("/", requireLogin, requirePermission("read_messages"), async (req, res, next) => {
  const other = req.query.with;
  if (typeof other !== "string" || other.trim() === "") {
    return res.status(400).json({ error: "with is required" });
  }
  if (other.trim() === req.session.user.username) {
    return res.status(400).json({ error: "choose another user to chat with" });
  }
  const paging = parsePaging(req.query);
  if (paging.error) {
    return res.status(400).json({ error: paging.error });
  }

  try {
    const friend = await userModel.findUserByUsername(other.trim());
    if (!friend) {
      return res.status(404).json({ error: "unknown user" });
    }

    const rows = await messageModel.getDirectMessages({
      userId: req.session.user.id,
      otherId: friend.id,
      afterId: paging.afterId,
      limit: paging.limit
    });
    const messages = toClientMessages(rows);
    res.status(200).json({ count: messages.length, messages });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------
 * POST /api/direct    body: { "recipient": "mariam", "text": "Hi!" }
 * 201 { message }
 * ------------------------------------------------------------------ */
router.post("/", requireLogin, requirePermission("send_message"), async (req, res, next) => {
  const { recipient, text } = req.body || {};

  if (typeof recipient !== "string" || recipient.trim() === "") {
    return res.status(400).json({ error: "recipient is required" });
  }
  if (typeof text !== "string" || text.trim() === "") {
    return res.status(400).json({ error: "text is required" });
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    return res
      .status(400)
      .json({ error: `text must be at most ${MAX_MESSAGE_LENGTH} characters` });
  }
  const sender = req.session.user;
  if (recipient.trim() === sender.username) {
    return res.status(400).json({ error: "you cannot send a message to yourself" });
  }

  try {
    const friend = await userModel.findUserByUsername(recipient.trim());
    if (!friend) {
      return res.status(404).json({ error: "unknown user" });
    }

    const clean = text.trim();
    const chatSession = await getOrCreateChatSession(req);
    const saved = await messageModel.saveDirectMessage({
      chatSessionId: chatSession.id,
      senderId: sender.id,
      recipientId: friend.id,
      encryptedText: encryptText(clean, chatSession.key)
    });

    res.status(201).json({
      message: {
        id: saved.id,
        sender: sender.username,
        recipient: friend.username,
        text: clean,
        sent_at: saved.sentAt,
        tampered: false
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
