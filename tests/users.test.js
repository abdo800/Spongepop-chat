/*
 * tests/users.test.js
 * Tests for GET /api/users. PostgreSQL must be running (settings in .env).
 * The test user is deleted at the end.
 */
require("dotenv").config();
const test = require("node:test");
const assert = require("node:assert");
const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../backend/db/db");
const usersRoutes = require("../backend/routes/users");

let server;
let baseUrl;
const testUser = "u_" + Math.random().toString(36).slice(2, 10);

test.before(async () => {
  const hash = await bcrypt.hash("Str0ng!Pass", 4);
  await db.query("INSERT INTO users (username, password_hash) VALUES ($1, $2)", [testUser, hash]);

  const app = express();
  app.use("/api/users", usersRoutes);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://localhost:${server.address().port}/api/users`;
});

test.after(async () => {
  await db.query("DELETE FROM users WHERE username = $1", [testUser]);
  server.close();
  await db.end();
});

test("GET: returns 200 with count and users", async () => {
  const response = await fetch(baseUrl);
  const data = await response.json();
  assert.strictEqual(response.status, 200);
  assert.strictEqual(data.count, data.users.length);
});

test("GET: a newly created user appears in the list with its role", async () => {
  const data = await (await fetch(baseUrl)).json();
  const found = data.users.find((u) => u.username === testUser);
  assert.ok(found);
  assert.strictEqual(found.role, "user");
});

test("GET: only username and role are sent (no password hash, no id)", async () => {
  const data = await (await fetch(baseUrl)).json();
  data.users.forEach((u) => {
    assert.deepStrictEqual(Object.keys(u).sort(), ["role", "username"]);
  });
});

test("GET: users are sorted by username", async () => {
  const data = await (await fetch(baseUrl)).json();
  const names = data.users.map((u) => u.username);
  const sorted = [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  assert.deepStrictEqual(names, sorted);
});
