/*
 * tests/messages.test.js
 * Group chat endpoints: login, permissions, encryption at rest, polling,
 * tamper detection, chat sessions and delete. Real HTTP + real database.
 */
const test = require("node:test");
const assert = require("node:assert");
const h = require("./helpers");

let server, baseUrl;
let alice, mod;                 // alice = role user, mod = role moderator
let aliceClient, modClient;
const users = [];

test.before(async () => {
  ({ server, baseUrl } = await h.startServer());
  alice = await h.createTestUser("user");
  mod = await h.createTestUser("moderator");
  users.push(alice, mod);
  aliceClient = await h.loginAs(baseUrl, alice);
  modClient = await h.loginAs(baseUrl, mod);
});

test.after(async () => {
  await h.deleteTestUsers(users);
  await h.stopServer(server);
  await h.db.end();
});

test("GET and POST: 401 when nobody is logged in", async () => {
  const anon = new h.Client(baseUrl);
  assert.strictEqual((await anon.get("/api/messages")).status, 401);
  assert.strictEqual((await anon.post("/api/messages", { text: "Hi" })).status, 401);
});

test("POST: valid message returns 201; the sender comes from the session", async () => {
  // The body tries to pretend to be "admin": it must be ignored.
  const { status, data } = await aliceClient.post("/api/messages", { text: "Hello", sender: "admin" });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.message.sender, alice.username);
  assert.strictEqual(data.message.text, "Hello");
  assert.ok(data.message.id);
  assert.ok(data.message.sent_at);
});

test("POST: invalid text returns 400", async () => {
  assert.strictEqual((await aliceClient.post("/api/messages", { text: "   " })).status, 400);
  assert.strictEqual((await aliceClient.post("/api/messages", {})).status, 400);
  assert.strictEqual((await aliceClient.post("/api/messages", { text: 123 })).status, 400);
  assert.strictEqual((await aliceClient.post("/api/messages", { text: "a".repeat(501) })).status, 400);
});

test("POST: the text is stored ENCRYPTED, as iv:tag:ciphertext", async () => {
  const text = "top secret " + Math.random();
  const { data } = await aliceClient.post("/api/messages", { text });
  const row = (await h.db.query("SELECT encrypted_text FROM messages WHERE id = $1", [data.message.id])).rows[0];
  assert.ok(!row.encrypted_text.includes("top secret"));
  assert.strictEqual(row.encrypted_text.split(":").length, 3);
});

test("GET: returns decrypted messages, oldest first", async () => {
  await aliceClient.post("/api/messages", { text: "first <b>one</b>" });
  await modClient.post("/api/messages", { text: "second one" });
  const { status, data } = await modClient.get("/api/messages?limit=2");
  assert.strictEqual(status, 200);
  assert.strictEqual(data.count, 2);
  assert.deepStrictEqual(data.messages.map((m) => m.text), ["first <b>one</b>", "second one"]);
  assert.deepStrictEqual(data.messages.map((m) => m.sender), [alice.username, mod.username]);
  assert.ok(data.messages.every((m) => m.tampered === false));
});

test("GET: ?after=<id> returns only newer messages", async () => {
  const sent = await aliceClient.post("/api/messages", { text: "marker" });
  const marker = sent.data.message.id;
  assert.strictEqual((await aliceClient.get(`/api/messages?after=${marker}`)).data.count, 0);
  await modClient.post("/api/messages", { text: "after marker" });
  const { data } = await aliceClient.get(`/api/messages?after=${marker}`);
  assert.deepStrictEqual(data.messages.map((m) => m.text), ["after marker"]);
});

test("GET: invalid after or limit returns 400", async () => {
  for (const query of ["after=abc", "after=-1", "limit=0", "limit=abc", "limit=100000"]) {
    assert.strictEqual((await aliceClient.get("/api/messages?" + query)).status, 400, query);
  }
});

test("GET: a message changed in the database is returned as tampered, without text", async () => {
  const { data } = await aliceClient.post("/api/messages", { text: "original text" });
  const id = data.message.id;
  const row = (await h.db.query("SELECT encrypted_text FROM messages WHERE id = $1", [id])).rows[0];
  const [iv, tag, cipher] = row.encrypted_text.split(":");
  const changed = [iv, tag, (cipher[0] === "0" ? "1" : "0") + cipher.slice(1)].join(":");
  await h.db.query("UPDATE messages SET encrypted_text = $1 WHERE id = $2", [changed, id]);

  const result = await aliceClient.get(`/api/messages?after=${id - 1}&limit=1`);
  assert.strictEqual(result.data.messages[0].id, id);
  assert.strictEqual(result.data.messages[0].tampered, true);
  assert.strictEqual(result.data.messages[0].text, null);
});

test("chat sessions: one key per login, a new key after a new login", async () => {
  const user = await h.createTestUser("user");
  users.push(user);
  const sessionOf = async (messageId) => (await h.db.query(
    "SELECT cs.id, cs.wrapped_key FROM messages m JOIN chat_sessions cs ON cs.id = m.chat_session_id WHERE m.id = $1",
    [messageId])).rows[0];

  const first = await h.loginAs(baseUrl, user);
  const a = (await first.post("/api/messages", { text: "one" })).data.message.id;
  const b = (await first.post("/api/messages", { text: "two" })).data.message.id;
  assert.strictEqual((await sessionOf(a)).id, (await sessionOf(b)).id);

  const second = await h.loginAs(baseUrl, user);
  const c = (await second.post("/api/messages", { text: "three" })).data.message.id;
  const sA = await sessionOf(a);
  const sC = await sessionOf(c);
  assert.notStrictEqual(sA.id, sC.id);
  assert.notStrictEqual(sA.wrapped_key, sC.wrapped_key);

  // Old messages still decrypt with their own session key.
  const { data } = await second.get("/api/messages?limit=200");
  const texts = data.messages.filter((m) => m.sender === user.username).map((m) => m.text);
  assert.deepStrictEqual(texts, ["one", "two", "three"]);
});

test("logout: the chat session gets an end time", async () => {
  const user = await h.createTestUser("user");
  users.push(user);
  const client = await h.loginAs(baseUrl, user);
  const id = (await client.post("/api/messages", { text: "bye" })).data.message.id;
  const sessionId = (await h.db.query("SELECT chat_session_id FROM messages WHERE id = $1", [id])).rows[0].chat_session_id;
  assert.strictEqual((await h.db.query("SELECT ended_at FROM chat_sessions WHERE id = $1", [sessionId])).rows[0].ended_at, null);
  await client.post("/api/auth/logout");
  assert.notStrictEqual((await h.db.query("SELECT ended_at FROM chat_sessions WHERE id = $1", [sessionId])).rows[0].ended_at, null);
});

// ----- DELETE /api/messages/:id (RBAC) -----
test("DELETE: nobody logged in -> 401, role user -> 403", async () => {
  const { data } = await aliceClient.post("/api/messages", { text: "keep me" });
  const id = data.message.id;
  assert.strictEqual((await new h.Client(baseUrl).delete(`/api/messages/${id}`)).status, 401);
  assert.strictEqual((await aliceClient.delete(`/api/messages/${id}`)).status, 403);
});

test("DELETE: moderator -> 200, then 404; invalid id -> 400", async () => {
  const { data } = await aliceClient.post("/api/messages", { text: "delete me" });
  const id = data.message.id;
  const ok = await modClient.delete(`/api/messages/${id}`);
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.data.deleted, id);
  assert.strictEqual((await modClient.delete(`/api/messages/${id}`)).status, 404);
  assert.strictEqual((await modClient.delete("/api/messages/abc")).status, 400);
  assert.strictEqual((await modClient.delete("/api/messages/0")).status, 400);
  assert.strictEqual((await modClient.delete("/api/messages/99999999999")).status, 400);
});

// ----- group chat and direct messages share one table: they must stay apart -----
test("a direct message never appears in the group chat", async () => {
  const text = "private " + Math.random();
  const sent = await aliceClient.post("/api/direct", { recipient: mod.username, text });
  assert.strictEqual(sent.status, 201);
  const group = (await modClient.get("/api/messages?limit=200")).data.messages;
  assert.ok(!group.some((m) => m.text === text));
  assert.ok(!group.some((m) => m.id === sent.data.message.id));
});

test("DELETE: a moderator cannot delete a direct message (404), and it stays readable", async () => {
  const sent = await aliceClient.post("/api/direct", { recipient: mod.username, text: "keep this private" });
  const id = sent.data.message.id;
  assert.strictEqual((await modClient.delete(`/api/messages/${id}`)).status, 404);
  const chat = (await modClient.get(`/api/direct?with=${alice.username}&limit=200`)).data.messages;
  assert.ok(chat.some((m) => m.id === id && m.text === "keep this private"));
});
