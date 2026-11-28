/*
 * db/seed.js
 * ------------------------------------------------------------
 * Adds the three demo users and three demo messages to the database.
 * Run it once with:   npm run seed
 * It is safe to run again: users that already exist are skipped, and
 * messages are only added when the messages table is empty.
 *
 * Demo logins:  admin / Admin@1234   mariam / Mariam@1234   omar / Omar@1234
 */

require("dotenv").config();
const bcrypt = require("bcryptjs");
const db = require("./db");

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
    for (const user of demoUsers) {
      const hash = await bcrypt.hash(user.password, 10);
      // ON CONFLICT is not used because the table may have no UNIQUE
      // constraint, so we check with WHERE NOT EXISTS instead.
      await db.query(
        `INSERT INTO users (username, password_hash, role)
         SELECT $1::varchar, $2::text, $3::varchar
          WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = $1)`,
        [user.username, hash, user.role]
      );
    }

    const count = await db.query("SELECT COUNT(*) AS total FROM messages");
    if (Number(count.rows[0].total) === 0) {
      for (const message of demoMessages) {
        await db.query(
          `INSERT INTO messages (sender_id, text)
           SELECT id, $2::varchar FROM users WHERE username = $1`,
          [message.sender, message.text]
        );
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
