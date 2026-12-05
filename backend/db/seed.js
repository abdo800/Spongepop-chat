/*
 * db/seed.js   (OPTIONAL demo data)
 * ------------------------------------------------------------
 * Adds three demo users and three demo messages, for trying the app quickly.
 * Run it with:   npm run seed:demo        (after schema.sql)
 *
 * It goes through the SAME code as the real app: passwords are bcrypt hashes,
 * and every message is encrypted with a chat session key that is stored
 * wrapped. It is safe to run again: existing users are skipped, and messages
 * are only added when the messages table is empty.
 *
 * Demo logins:  admin / Admin@1234   mariam / Mariam@1234   omar / Omar@1234
 * DELETE these users before you show or publish a real deployment.
 */

require("dotenv").config();
const bcrypt = require("bcryptjs");
const db = require("./db");
const userModel = require("../models/userModel");
const chatSessionModel = require("../models/chatSessionModel");
const messageModel = require("../models/messageModel");
const { generateSessionKey, wrapKey, encryptText } = require("../utils/crypto");

const demoUsers = [
  { username: "admin",  password: "Admin@1234",  role: "admin" },
  { username: "mariam", password: "Mariam@1234", role: "moderator" },
  { username: "omar",   password: "Omar@1234",   role: "user" }
];

const demoMessages = [
  { sender: "admin",  text: "Welcome to SpongePop Chat!" },
  { sender: "mariam", text: "Hi everyone, is the server running?" },
  { sender: "omar",   text: "Yes, it works on my machine :)" }
];

async function seed() {
  try {
    const ids = {};
    for (const demo of demoUsers) {
      let user = await userModel.findUserByUsername(demo.username);
      if (!user) {
        const hash = await bcrypt.hash(demo.password, 12);
        user = await userModel.createUser(demo.username, hash);
        await userModel.updateUserRole(user.id, demo.role);
      }
      ids[demo.username] = user.id;
    }

    const count = await db.query("SELECT COUNT(*) AS total FROM messages");
    if (Number(count.rows[0].total) === 0) {
      for (const message of demoMessages) {
        // One short chat session (and one new key) per demo message
        const key = generateSessionKey();
        const sessionId = await chatSessionModel.createChatSession(ids[message.sender], wrapKey(key));
        await messageModel.saveMessage({
          chatSessionId: sessionId,
          senderId: ids[message.sender],
          encryptedText: encryptText(message.text, key)
        });
        await chatSessionModel.endChatSession(sessionId);
      }
    }

    console.log("Seed finished.");
  } catch (err) {
    console.error("Seed failed:", err.message);
  } finally {
    await db.end();
  }
}

seed();
