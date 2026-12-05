/*
 * tests/crypto.test.js
 * Unit tests for backend/utils/crypto.js (no database needed).
 * All 7 must pass: then the encryption works.
 */
const test = require("node:test");
const assert = require("node:assert");
const nodeCrypto = require("crypto");

// Use the MASTER_KEY of .env if there is one, otherwise a random one for the test.
require("dotenv").config();
process.env.MASTER_KEY = process.env.MASTER_KEY || nodeCrypto.randomBytes(32).toString("hex");

const {
  generateSessionKey, encryptText, decryptText, wrapKey, unwrapKey
} = require("../backend/utils/crypto");

test("generateSessionKey: 32 random bytes, different every time", () => {
  const a = generateSessionKey();
  const b = generateSessionKey();
  assert.ok(Buffer.isBuffer(a));
  assert.strictEqual(a.length, 32);
  assert.notStrictEqual(a.toString("hex"), b.toString("hex"));
});

test("encryptText: format is iv:tag:ciphertext (12-byte iv, 16-byte tag)", () => {
  const packed = encryptText("hello", generateSessionKey());
  const parts = packed.split(":");
  assert.strictEqual(parts.length, 3);
  assert.match(parts[0], /^[0-9a-f]{24}$/);
  assert.match(parts[1], /^[0-9a-f]{32}$/);
  assert.match(parts[2], /^[0-9a-f]+$/);
  assert.ok(!packed.includes("hello"));
});

test("encryptText: same text twice gives different results (new IV each time)", () => {
  const key = generateSessionKey();
  assert.notStrictEqual(encryptText("same", key), encryptText("same", key));
});

test("decryptText: gives back the original text (including emoji and symbols)", () => {
  const key = generateSessionKey();
  const text = "Hi 🧽 <b>x</b> & 'quotes' \"ok\"";
  assert.strictEqual(decryptText(encryptText(text, key), key), text);
});

test("decryptText: changed ciphertext throws (tamper detection)", () => {
  const key = generateSessionKey();
  const [iv, tag, data] = encryptText("secret message", key).split(":");
  const flipped = (data[0] === "0" ? "1" : "0") + data.slice(1);
  assert.throws(() => decryptText([iv, tag, flipped].join(":"), key));
});

test("decryptText: wrong key or bad format throws", () => {
  const packed = encryptText("secret", generateSessionKey());
  assert.throws(() => decryptText(packed, generateSessionKey()));
  assert.throws(() => decryptText("not-encrypted", generateSessionKey()));
  assert.throws(() => decryptText(null, generateSessionKey()));
});

test("wrapKey / unwrapKey: round trip, and the wrapped key hides the key", () => {
  const key = generateSessionKey();
  const wrapped = wrapKey(key);
  assert.ok(!wrapped.includes(key.toString("hex")));
  assert.deepStrictEqual(unwrapKey(wrapped), key);
  assert.strictEqual(unwrapKey(wrapped).length, 32);
});
