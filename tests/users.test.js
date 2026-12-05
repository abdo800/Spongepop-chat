/*
 * tests/users.test.js
 * GET /api/users (the chat sidebar). Login is required, and only the
 * username and role are sent.
 */
const test = require("node:test");
const assert = require("node:assert");
const h = require("./helpers");

let server, baseUrl, user, client;

test.before(async () => {
  ({ server, baseUrl } = await h.startServer());
  user = await h.createTestUser("user");
  client = await h.loginAs(baseUrl, user);
});

test.after(async () => {
  await h.deleteTestUsers([user]);
  await h.stopServer(server);
  await h.db.end();
});

test("GET: 401 when nobody is logged in", async () => {
  assert.strictEqual((await new h.Client(baseUrl).get("/api/users")).status, 401);
});

test("GET: returns 200 with count and users", async () => {
  const { status, data } = await client.get("/api/users");
  assert.strictEqual(status, 200);
  assert.strictEqual(data.count, data.users.length);
  assert.ok(data.users.some((u) => u.username === user.username && u.role === "user"));
});

test("GET: users only have username and role (no id, no hash)", async () => {
  const { data } = await client.get("/api/users");
  data.users.forEach((u) => assert.deepStrictEqual(Object.keys(u).sort(), ["role", "username"]));
  assert.ok(!JSON.stringify(data).includes("$2"));
});

test("GET: users are sorted by name", async () => {
  const { data } = await client.get("/api/users");
  const names = data.users.map((u) => u.username);
  assert.deepStrictEqual(names, [...names].sort());
});
