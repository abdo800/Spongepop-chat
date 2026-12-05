/*
 * tests/rbac.test.js
 * Role-Based Access Control: the helper functions, the permissions of the
 * three roles, and one request per row of the test table in the brief.
 */
const test = require("node:test");
const assert = require("node:assert");
const h = require("./helpers");
const { hasPermission, requirePermission, requireLogin } = require("../backend/middleware/auth");
const userModel = require("../backend/models/userModel");
const { getPermissionsForRole, ROLE_PERMISSIONS } = require("../backend/utils/permissions");

let server, baseUrl;
let user, moderator, admin;
let userClient, moderatorClient, adminClient;
const users = [];

test.before(async () => {
  ({ server, baseUrl } = await h.startServer());
  user = await h.createTestUser("user");
  moderator = await h.createTestUser("moderator");
  admin = await h.createTestUser("admin");
  users.push(user, moderator, admin);
  userClient = await h.loginAs(baseUrl, user);
  moderatorClient = await h.loginAs(baseUrl, moderator);
  adminClient = await h.loginAs(baseUrl, admin);
});

test.after(async () => {
  await h.deleteTestUsers(users);
  await h.stopServer(server);
  await h.db.end();
});

// A fake response object, so the middleware can be tested without HTTP.
function fakeResponse() {
  const res = { statusCode: null, body: null };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
}

// ----- hasPermission -----
test("hasPermission: true when the name is in the list", () => {
  assert.strictEqual(hasPermission(["read_messages", "send_message"], "send_message"), true);
});

test("hasPermission: false when the name is not in the list", () => {
  assert.strictEqual(hasPermission(["read_messages"], "manage_users"), false);
  assert.strictEqual(hasPermission([], "read_messages"), false);
});

test("hasPermission: false (no crash) when the list is missing or not an array", () => {
  assert.strictEqual(hasPermission(undefined, "read_messages"), false);
  assert.strictEqual(hasPermission(null, "read_messages"), false);
  assert.strictEqual(hasPermission("read_messages", "read_messages"), false);
});

// ----- permissions of the three roles (utils/permissions.js) -----
test("getUserPermissions: user, moderator and admin match the RBAC table", async () => {
  assert.deepStrictEqual(await userModel.getUserPermissions(user.id), ["read_messages", "send_message"]);
  assert.deepStrictEqual(await userModel.getUserPermissions(moderator.id), ["delete_any_message", "read_messages", "send_message"]);
  assert.deepStrictEqual(await userModel.getUserPermissions(admin.id), ["delete_any_message", "manage_users", "read_messages", "send_message"]);
});

test("getPermissionsForRole: unknown role gets nothing; the returned list is a copy", () => {
  assert.deepStrictEqual(getPermissionsForRole("superadmin"), []);
  assert.deepStrictEqual(getPermissionsForRole("__proto__"), []);
  assert.deepStrictEqual(getPermissionsForRole(undefined), []);
  const copy = getPermissionsForRole("user");
  copy.push("manage_users"); // changing the copy must not change the table
  assert.deepStrictEqual(getPermissionsForRole("user"), ["read_messages", "send_message"]);
  assert.throws(() => { "use strict"; ROLE_PERMISSIONS.user.push("manage_users"); });
});

test("getUserPermissions: an unknown user has no permissions", async () => {
  assert.deepStrictEqual(await userModel.getUserPermissions(2147483000), []);
});

// ----- middleware -----
test("requireLogin: 401 without a session user, next() with one", () => {
  const res = fakeResponse();
  let called = false;
  requireLogin({ session: {} }, res, () => { called = true; });
  assert.strictEqual(res.statusCode, 401);
  assert.strictEqual(called, false);

  requireLogin({ session: { user: { id: 1 } } }, fakeResponse(), () => { called = true; });
  assert.strictEqual(called, true);
});

test("requirePermission: 403 for a user without it, next() for an admin", async () => {
  const check = requirePermission("manage_users");

  const denied = fakeResponse();
  let deniedCalled = false;
  await check({ session: { user: { id: user.id } } }, denied, () => { deniedCalled = true; });
  assert.strictEqual(denied.statusCode, 403);
  assert.strictEqual(deniedCalled, false);

  let allowed = false;
  await check({ session: { user: { id: admin.id } } }, fakeResponse(), () => { allowed = true; });
  assert.strictEqual(allowed, true);
});

test("requirePermission: never trusts a role sent by the browser", async () => {
  const res = fakeResponse();
  let called = false;
  const req = { session: { user: { id: user.id, role: "admin" } }, body: { role: "admin" } };
  await requirePermission("manage_users")(req, res, () => { called = true; });
  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(called, false);
});

test("requirePermission: fails closed when the database fails", async () => {
  // id "x" makes PostgreSQL throw: the middleware must pass the error on, not call next() as if allowed.
  let nextArg;
  await requirePermission("read_messages")({ session: { user: { id: "x" } } }, fakeResponse(), (arg) => { nextArg = arg; });
  assert.ok(nextArg instanceof Error);
});

// ----- the test table from the brief, one request each -----
test("GET /api/messages as nobody -> 401", async () => {
  assert.strictEqual((await new h.Client(baseUrl).get("/api/messages")).status, 401);
});

test("DELETE /api/messages/:id: user 403, moderator 200", async () => {
  const id = (await userClient.post("/api/messages", { text: "rbac" })).data.message.id;
  assert.strictEqual((await userClient.delete(`/api/messages/${id}`)).status, 403);
  assert.strictEqual((await moderatorClient.delete(`/api/messages/${id}`)).status, 200);
});

test("GET /api/admin/users: nobody 401, user 403, moderator 403, admin 200", async () => {
  assert.strictEqual((await new h.Client(baseUrl).get("/api/admin/users")).status, 401);
  assert.strictEqual((await userClient.get("/api/admin/users")).status, 403);
  assert.strictEqual((await moderatorClient.get("/api/admin/users")).status, 403);
  assert.strictEqual((await adminClient.get("/api/admin/users")).status, 200);
});

test("PATCH own role as admin -> 400", async () => {
  const { status } = await adminClient.patch(`/api/admin/users/${admin.id}/role`, { role: "user" });
  assert.strictEqual(status, 400);
});

test("a role change applies at once, without logging in again", async () => {
  const target = await h.createTestUser("user");
  users.push(target);
  const client = await h.loginAs(baseUrl, target);
  const id = (await userClient.post("/api/messages", { text: "promote test" })).data.message.id;

  assert.strictEqual((await client.delete(`/api/messages/${id}`)).status, 403);
  assert.strictEqual((await adminClient.patch(`/api/admin/users/${target.id}/role`, { role: "moderator" })).status, 200);
  assert.strictEqual((await client.delete(`/api/messages/${id}`)).status, 200); // same cookie, new power
});
