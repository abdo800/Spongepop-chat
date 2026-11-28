/*
 * tests/auth.test.js
 * Tests for the auth endpoints. It starts a small Express app with only the
 * auth routes on a free port, sends real HTTP requests, then closes it.
 *
 * These tests use the REAL database (from your .env file), so PostgreSQL
 * must be running. Test users are created with a random name and deleted
 * at the end.
 * Run with:  npm test
 */
require("dotenv").config();
const test = require("node:test");
const assert = require("node:assert");
const express = require("express");
const db = require("../backend/db/db");
const authRoutes = require("../backend/routes/auth");

let server;
let baseUrl;

// Random name so test runs do not clash (max 20 characters allowed)
const testUser = "t_" + Math.random().toString(36).slice(2, 10);
const testPassword = "Str0ng!Pass";

test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  await new Promise((resolve) => {
    server = app.listen(0, resolve); // port 0 = any free port
  });
  baseUrl = `http://localhost:${server.address().port}/api/auth`;
});

test.after(async () => {
  await db.query("DELETE FROM users WHERE username = $1", [testUser]);
  server.close();
  await db.end();
});

// Helper: send a POST request with a JSON body
async function post(path, body) {
  const response = await fetch(baseUrl + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return { status: response.status, data: await response.json() };
}

// ----- POST /password-strength -----
test("password-strength: valid password returns 200 and a result", async () => {
  const { status, data } = await post("/password-strength", { password: testPassword });
  assert.strictEqual(status, 200);
  assert.strictEqual(data.strength, "strong");
});

test("password-strength: missing password returns 400", async () => {
  const { status } = await post("/password-strength", {});
  assert.strictEqual(status, 400);
});

// ----- POST /signup -----
test("signup: valid data returns 201 without a password", async () => {
  const { status, data } = await post("/signup", { username: testUser, password: testPassword });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.user.username, testUser);
  assert.strictEqual(data.user.role, "user");
  assert.strictEqual(data.user.password, undefined);
  assert.strictEqual(data.user.password_hash, undefined);
});

test("signup: the password is stored as a hash, not as plain text", async () => {
  const result = await db.query("SELECT password_hash FROM users WHERE username = $1", [testUser]);
  assert.notStrictEqual(result.rows[0].password_hash, testPassword);
  assert.ok(result.rows[0].password_hash.startsWith("$2")); // bcrypt hashes start with $2
});

test("signup: username already taken returns 409", async () => {
  const { status } = await post("/signup", { username: testUser, password: testPassword });
  assert.strictEqual(status, 409);
});

test("signup: weak password returns 400", async () => {
  const { status, data } = await post("/signup", { username: "newuser", password: "abc" });
  assert.strictEqual(status, 400);
  assert.strictEqual(data.error, "password is too weak");
});

test("signup: invalid username characters returns 400", async () => {
  const { status } = await post("/signup", { username: "bad name!", password: testPassword });
  assert.strictEqual(status, 400);
});

test("signup: missing fields return 400", async () => {
  assert.strictEqual((await post("/signup", {})).status, 400);
  assert.strictEqual((await post("/signup", { username: "validname" })).status, 400);
});

// ----- POST /login -----
test("login: correct details return 200 with username and role", async () => {
  const { status, data } = await post("/login", { username: testUser, password: testPassword });
  assert.strictEqual(status, 200);
  assert.deepStrictEqual(data, { username: testUser, role: "user" });
});

test("login: wrong password and unknown user give the SAME 401 message", async () => {
  const wrongPassword = await post("/login", { username: testUser, password: "nope" });
  const unknownUser = await post("/login", { username: "ghost_user_x", password: "nope" });
  assert.strictEqual(wrongPassword.status, 401);
  assert.strictEqual(unknownUser.status, 401);
  assert.strictEqual(wrongPassword.data.error, unknownUser.data.error);
});

test("login: SQL injection text does not log in", async () => {
  const { status } = await post("/login", { username: "' OR '1'='1", password: "' OR '1'='1" });
  assert.strictEqual(status, 401);
});

test("login: empty input returns 400", async () => {
  const { status } = await post("/login", { username: "", password: "" });
  assert.strictEqual(status, 400);
});
