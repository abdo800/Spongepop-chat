/*
 * tests/direct.test.js
 * One-to-one chat: login, privacy between users, encryption at rest.
 */
const test = require("node:test");
const assert = require("node:assert");
const h = require("./helpers");

let server, baseUrl;
let alice, bob, carol;
let aliceClient, bobClient, carolClient;
const users = [];

test.before(async () => {
  ({ server, baseUrl } = await h.startServer());
  alice = await h.createTestUser("user");
  bob = await h.createTestUser("user");
  carol = await h.createTestUser("user");
  users.push(alice, bob, carol);
  aliceClient = await h.loginAs(baseUrl, alice);
  bobClient = await h.loginAs(baseUrl, bob);
  carolClient = await h.loginAs(baseUrl, carol);
});

test.after(async () => {
  await h.deleteTestUsers(users);
  await h.stopServer(server);
  await h.db.end();
});

test("GET and POST: 401 when nobody is logged in", async () => {
  const anon = new h.Client(baseUrl);
  assert.strictEqual((await anon.get(`/api/direct?with=${bob.username}`)).status, 401);
  assert.strictEqual((await anon.post("/api/direct", { recipient: bob.username, text: "Hi" })).status, 401);
});

test("POST: valid message returns 201; the sender comes from the session", async () => {
  const { status, data } = await aliceClient.post("/api/direct", {
    recipient: bob.username, text: "Hello Bob", sender: carol.username // ignored
  });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.message.sender, alice.username);
  assert.strictEqual(data.message.recipient, bob.username);
  assert.strictEqual(data.message.text, "Hello Bob");
});

test("POST: invalid input -> 400, unknown recipient -> 404, yourself -> 400", async () => {
  assert.strictEqual((await aliceClient.post("/api/direct", { recipient: bob.username, text: "  " })).status, 400);
  assert.strictEqual((await aliceClient.post("/api/direct", { recipient: bob.username, text: "a".repeat(501) })).status, 400);
  assert.strictEqual((await aliceClient.post("/api/direct", { text: "Hi" })).status, 400);
  assert.strictEqual((await aliceClient.post("/api/direct", { recipient: "nobody_here", text: "Hi" })).status, 404);
  assert.strictEqual((await aliceClient.post("/api/direct", { recipient: alice.username, text: "Hi" })).status, 400);
});

test("POST: the text is stored ENCRYPTED", async () => {
  const { data } = await aliceClient.post("/api/direct", { recipient: bob.username, text: "hidden words" });
  const row = (await h.db.query("SELECT encrypted_text FROM messages WHERE id = $1", [data.message.id])).rows[0];
  assert.ok(!row.encrypted_text.includes("hidden"));
  assert.strictEqual(row.encrypted_text.split(":").length, 3);
});

test("GET: both users see the same conversation, oldest first, with <b> kept as text", async () => {
  await bobClient.post("/api/direct", { recipient: alice.username, text: "<b>hi</b> Alice" });
  const fromAlice = await aliceClient.get(`/api/direct?with=${bob.username}`);
  const fromBob = await bobClient.get(`/api/direct?with=${alice.username}`);
  assert.strictEqual(fromAlice.status, 200);
  assert.deepStrictEqual(
    fromAlice.data.messages.map((m) => m.text),
    ["Hello Bob", "hidden words", "<b>hi</b> Alice"]
  );
  assert.deepStrictEqual(fromAlice.data.messages, fromBob.data.messages);
});

test("GET: a third user cannot read the conversation of two others", async () => {
  // Carol asks for her conversation with Alice and sees none of Alice and Bob's messages.
  const { data } = await carolClient.get(`/api/direct?with=${alice.username}`);
  assert.strictEqual(data.count, 0);
  const asBob = await carolClient.get(`/api/direct?with=${bob.username}`);
  assert.strictEqual(asBob.data.count, 0);
});

test("GET: ?after=<id> returns only newer messages", async () => {
  const all = (await aliceClient.get(`/api/direct?with=${bob.username}`)).data.messages;
  const last = all[all.length - 1].id;
  assert.strictEqual((await aliceClient.get(`/api/direct?with=${bob.username}&after=${last}`)).data.count, 0);
  await bobClient.post("/api/direct", { recipient: alice.username, text: "newer" });
  const { data } = await aliceClient.get(`/api/direct?with=${bob.username}&after=${last}`);
  assert.deepStrictEqual(data.messages.map((m) => m.text), ["newer"]);
});

test("GET: missing with -> 400, yourself -> 400, unknown user -> 404, bad limit -> 400", async () => {
  assert.strictEqual((await aliceClient.get("/api/direct")).status, 400);
  assert.strictEqual((await aliceClient.get(`/api/direct?with=${alice.username}`)).status, 400);
  assert.strictEqual((await aliceClient.get("/api/direct?with=nobody_here")).status, 404);
  assert.strictEqual((await aliceClient.get(`/api/direct?with=${bob.username}&limit=-3`)).status, 400);
});

test("GET: a changed direct message is returned as tampered", async () => {
  const { data } = await aliceClient.post("/api/direct", { recipient: bob.username, text: "do not touch" });
  const id = data.message.id;
  await h.db.query("UPDATE messages SET encrypted_text = $1 WHERE id = $2", ["00:00:00", id]);
  const result = await aliceClient.get(`/api/direct?with=${bob.username}&after=${id - 1}&limit=1`);
  assert.strictEqual(result.data.messages[0].tampered, true);
  assert.strictEqual(result.data.messages[0].text, null);
});
