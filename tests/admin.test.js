/*
 * tests/admin.test.js
 * Admin endpoints: GET /api/admin/users and PATCH /api/admin/users/:id/role.
 */
const test = require("node:test");
const assert = require("node:assert");
const h = require("./helpers");

let server, baseUrl;
let admin, moderator, target;
let adminClient, moderatorClient;
const users = [];

test.before(async () => {
  ({ server, baseUrl } = await h.startServer());
  admin = await h.createTestUser("admin");
  moderator = await h.createTestUser("moderator");
  target = await h.createTestUser("user");
  users.push(admin, moderator, target);
  adminClient = await h.loginAs(baseUrl, admin);
  moderatorClient = await h.loginAs(baseUrl, moderator);
});

test.after(async () => {
  await h.deleteTestUsers(users);
  await h.stopServer(server);
  await h.db.end();
});

test("GET users: admin gets id, username, role, createdAt and no hashes", async () => {
  const { status, data } = await adminClient.get("/api/admin/users");
  assert.strictEqual(status, 200);
  assert.strictEqual(data.count, data.users.length);
  const row = data.users.find((u) => u.username === target.username);
  assert.deepStrictEqual(Object.keys(row).sort(), ["createdAt", "id", "role", "username"]);
  assert.strictEqual(row.role, "user");
  assert.ok(!JSON.stringify(data).includes("$2"));
});

test("PATCH role: moderator gets 403, nobody logged in gets 401", async () => {
  const body = { role: "admin" };
  assert.strictEqual((await moderatorClient.patch(`/api/admin/users/${target.id}/role`, body)).status, 403);
  assert.strictEqual((await new h.Client(baseUrl).patch(`/api/admin/users/${target.id}/role`, body)).status, 401);
});

test("PATCH role: invalid id -> 400, unknown role -> 400, missing role -> 400", async () => {
  assert.strictEqual((await adminClient.patch("/api/admin/users/abc/role", { role: "user" })).status, 400);
  assert.strictEqual((await adminClient.patch("/api/admin/users/99999999999/role", { role: "user" })).status, 400);
  assert.strictEqual((await adminClient.patch(`/api/admin/users/${target.id}/role`, { role: "superadmin" })).status, 400);
  assert.strictEqual((await adminClient.patch(`/api/admin/users/${target.id}/role`, {})).status, 400);
});

test("PATCH role: an admin cannot change their own role", async () => {
  const { status, data } = await adminClient.patch(`/api/admin/users/${admin.id}/role`, { role: "user" });
  assert.strictEqual(status, 400);
  assert.match(data.error, /own role/);
});

test("PATCH role: unknown user -> 404", async () => {
  assert.strictEqual((await adminClient.patch("/api/admin/users/2147483000/role", { role: "user" })).status, 404);
});

test("PATCH role: changes the role and the list shows it", async () => {
  const { status, data } = await adminClient.patch(`/api/admin/users/${target.id}/role`, { role: "moderator" });
  assert.strictEqual(status, 200);
  assert.deepStrictEqual(data.user, { id: target.id, username: target.username, role: "moderator" });
  const list = (await adminClient.get("/api/admin/users")).data.users;
  assert.strictEqual(list.find((u) => u.id === target.id).role, "moderator");
});
