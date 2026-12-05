/*
 * tests/auth.test.js
 * Signup, login (bcrypt, sessions), logout and /me, with real HTTP requests
 * and the real database. Test users are deleted at the end.
 */
const test = require("node:test");
const assert = require("node:assert");
const h = require("./helpers");

let server, baseUrl;
const created = [];
const newName = () => "a_" + Math.random().toString(36).slice(2, 10);

test.before(async () => {
  ({ server, baseUrl } = await h.startServer());
});

test.after(async () => {
  await h.deleteTestUsers(created.map((username) => ({ username })));
  await h.stopServer(server);
  await h.db.end();
});

// ----- password-strength -----
test("password-strength: valid password returns 200 and a result", async () => {
  const { status, data } = await new h.Client(baseUrl).post("/api/auth/password-strength", { password: h.PASSWORD });
  assert.strictEqual(status, 200);
  assert.strictEqual(data.strength, "strong");
});

test("password-strength: missing password returns 400", async () => {
  const { status } = await new h.Client(baseUrl).post("/api/auth/password-strength", {});
  assert.strictEqual(status, 400);
});

// ----- signup -----
test("signup: valid input returns 201, role user, and no password or hash", async () => {
  const username = newName();
  created.push(username);
  const { status, data } = await new h.Client(baseUrl).post("/api/auth/signup", { username, password: h.PASSWORD });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.user.username, username);
  assert.strictEqual(data.user.role, "user");
  assert.ok(!JSON.stringify(data).includes(h.PASSWORD));
  assert.strictEqual(data.user.password_hash, undefined);
  assert.strictEqual(data.user.passwordHash, undefined);
});

test("signup: the database stores a bcrypt hash, never the password", async () => {
  const username = newName();
  created.push(username);
  await new h.Client(baseUrl).post("/api/auth/signup", { username, password: h.PASSWORD });
  const row = (await h.db.query("SELECT password_hash FROM users WHERE username = $1", [username])).rows[0];
  assert.match(row.password_hash, /^\$2[aby]\$12\$/); // bcrypt, cost 12
  assert.notStrictEqual(row.password_hash, h.PASSWORD);
});

test("signup: same username again (any letter case) returns 409", async () => {
  const username = newName();
  created.push(username);
  const client = new h.Client(baseUrl);
  await client.post("/api/auth/signup", { username, password: h.PASSWORD });
  assert.strictEqual((await client.post("/api/auth/signup", { username, password: h.PASSWORD })).status, 409);
  assert.strictEqual((await client.post("/api/auth/signup", { username: username.toUpperCase(), password: h.PASSWORD })).status, 409);
});

test("signup: weak password returns 400 with feedback", async () => {
  const { status, data } = await new h.Client(baseUrl).post("/api/auth/signup", { username: newName(), password: "abc" });
  assert.strictEqual(status, 400);
  assert.ok(Array.isArray(data.feedback));
});

test("signup: invalid or missing username returns 400", async () => {
  const client = new h.Client(baseUrl);
  assert.strictEqual((await client.post("/api/auth/signup", { username: "a b", password: h.PASSWORD })).status, 400);
  assert.strictEqual((await client.post("/api/auth/signup", { username: "ab", password: h.PASSWORD })).status, 400);
  assert.strictEqual((await client.post("/api/auth/signup", { password: h.PASSWORD })).status, 400);
});

// ----- login -----
test("login: correct password returns 200 and a safe session cookie", async () => {
  const user = await h.createTestUser("user");
  created.push(user.username);
  const client = new h.Client(baseUrl);
  const { status, data } = await client.post("/api/auth/login", { username: user.username, password: user.password });
  assert.strictEqual(status, 200);
  assert.strictEqual(data.username, user.username);
  assert.strictEqual(data.role, "user");
  assert.match(client.lastSetCookie, /^sid=/);
  assert.match(client.lastSetCookie, /HttpOnly/i);
  assert.match(client.lastSetCookie, /SameSite=Strict/i);
});

test("login: wrong password and unknown user give the SAME 401 message", async () => {
  const user = await h.createTestUser("user");
  created.push(user.username);
  const client = new h.Client(baseUrl);
  const wrongPassword = await client.post("/api/auth/login", { username: user.username, password: "Wrong!Pass1" });
  const unknownUser = await client.post("/api/auth/login", { username: "nobody_here", password: "Wrong!Pass1" });
  assert.strictEqual(wrongPassword.status, 401);
  assert.strictEqual(unknownUser.status, 401);
  assert.deepStrictEqual(wrongPassword.data, unknownUser.data);
  assert.strictEqual(wrongPassword.data.error, "invalid username or password");
});

test("login: missing fields return 400", async () => {
  const client = new h.Client(baseUrl);
  assert.strictEqual((await client.post("/api/auth/login", { username: "x" })).status, 400);
  assert.strictEqual((await client.post("/api/auth/login", {})).status, 400);
});

test("login: a new session id is created at login (no session fixation)", async () => {
  const user = await h.createTestUser("user");
  created.push(user.username);
  const client = new h.Client(baseUrl);
  await client.post("/api/auth/login", { username: user.username, password: user.password });
  const first = client.cookie;
  await client.post("/api/auth/login", { username: user.username, password: user.password });
  assert.notStrictEqual(client.cookie, first);
});

// ----- me and logout -----
test("me: 401 when not logged in", async () => {
  assert.strictEqual((await new h.Client(baseUrl).get("/api/auth/me")).status, 401);
});

test("me: returns id, username, role and permissions", async () => {
  const user = await h.createTestUser("moderator");
  created.push(user.username);
  const client = await h.loginAs(baseUrl, user);
  const { status, data } = await client.get("/api/auth/me");
  assert.strictEqual(status, 200);
  assert.strictEqual(data.username, user.username);
  assert.strictEqual(data.role, "moderator");
  assert.deepStrictEqual(data.permissions, ["delete_any_message", "read_messages", "send_message"]);
  assert.strictEqual(data.passwordHash, undefined);
});

test("logout: ends the login session; /me is 401 afterwards", async () => {
  const user = await h.createTestUser("user");
  created.push(user.username);
  const client = await h.loginAs(baseUrl, user);
  assert.strictEqual((await client.post("/api/auth/logout")).status, 200);
  assert.strictEqual((await client.get("/api/auth/me")).status, 401);
});

test("logout: 401 when not logged in", async () => {
  assert.strictEqual((await new h.Client(baseUrl).post("/api/auth/logout")).status, 401);
});
