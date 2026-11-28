/*
 * tests/messages.test.js
 * Tests for the two given endpoints (GET and POST /api/messages) now that
 * they use the database. PostgreSQL must be running (settings in .env).
 * The test user and its messages are deleted at the end.
 */
require("dotenv").config();
const test = require("node:test");
const assert = require("node:assert");
const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../backend/db/db");
const messagesRoutes = require("../backend/routes/messages");

let server;
let baseUrl;
const testUser = "m_" + Math.random().toString(36).slice(2, 10);

test.before(async () => {
  // Create a user to send messages with
  const hash = await bcrypt.hash("Str0ng!Pass", 4);
  await db.query("INSERT INTO users (username, password_hash) VALUES ($1, $2)", [testUser, hash]);

  const app = express();
  app.use(express.json());
  app.use("/api/messages", messagesRoutes);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://localhost:${server.address().port}/api/messages`;
});

test.after(async () => {
  // Messages are deleted too (ON DELETE CASCADE in the schema)
  await db.query("DELETE FROM users WHERE username = $1", [testUser]);
  server.close();
  await db.end();
});

async function send(body) {
  const response = await fetch(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return { status: response.status, data: await response.json() };
}

test("POST: valid message returns 201 with sender username", async () => {
  const { status, data } = await send({ sender: testUser, text: "Hello" });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.message.sender, testUser);
  assert.strictEqual(data.message.text, "Hello");
  assert.ok(data.message.id);
  assert.ok(data.message.sent_at);
});

test("POST: empty text returns 400", async () => {
  assert.strictEqual((await send({ sender: testUser, text: "   " })).status, 400);
});

test("POST: text longer than 500 characters returns 400", async () => {
  assert.strictEqual((await send({ sender: testUser, text: "a".repeat(501) })).status, 400);
});

test("POST: unknown sender returns 404", async () => {
  assert.strictEqual((await send({ sender: "nobody_here", text: "Hi" })).status, 404);
});

test("POST: HTML text is saved as plain text (not changed)", async () => {
  const { status, data } = await send({ sender: testUser, text: "<b>hi</b>" });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.message.text, "<b>hi</b>");
});

test("GET: returns count and messages (oldest first)", async () => {
  const response = await fetch(baseUrl);
  const data = await response.json();
  assert.strictEqual(response.status, 200);
  assert.strictEqual(data.count, data.messages.length);
  const times = data.messages.map((m) => new Date(m.sent_at).getTime());
  assert.deepStrictEqual(times, [...times].sort((a, b) => a - b));
});

test("GET: ?limit=1 returns only the last message", async () => {
  const response = await fetch(baseUrl + "?limit=1");
  const data = await response.json();
  assert.strictEqual(response.status, 200);
  assert.strictEqual(data.count, 1);
  assert.strictEqual(data.messages[0].text, "<b>hi</b>"); // the newest one we sent
});

test("GET: invalid limit returns 400", async () => {
  assert.strictEqual((await fetch(baseUrl + "?limit=abc")).status, 400);
  assert.strictEqual((await fetch(baseUrl + "?limit=-5")).status, 400);
});
