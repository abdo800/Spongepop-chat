/*
 * utils/crypto.js  (Milestone 3, Task 5)
 * ------------------------------------------------------------
 * Envelope encryption with AES-256-GCM (Node's built-in "crypto" module).
 *
 *   - Every chat session gets its own random SESSION KEY (one-time key).
 *   - Messages are encrypted with that session key.
 *   - The session key is itself encrypted ("wrapped") with the MASTER KEY
 *     from .env before it is stored, so the database never holds a usable key.
 *
 * Every encrypted value is one string (stored as text in the database):
 *
 *     "<iv as hex>:<auth tag as hex>:<ciphertext as hex>"
 *
 * AES-GCM also gives AUTHENTICATION: if anybody changes the stored data,
 * decryptText() throws instead of returning wrong text. That is how the
 * chat page notices a message that was edited directly in the database.
 */

const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;   // 256 bits
const IV_BYTES = 12;    // 96 bits: the recommended IV size for GCM
const TAG_BYTES = 16;   // 128-bit authentication tag

// Read the master key from .env when it is needed (not when the file loads),
// and refuse to continue if it is missing or the wrong length.
function getMasterKey() {
  const hex = process.env.MASTER_KEY;
  if (typeof hex !== "string" || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error("MASTER_KEY must be 64 hex characters (32 bytes)");
  }
  return Buffer.from(hex, "hex");
}

// 1) A new random 32-byte key. crypto.randomBytes is cryptographically
//    secure. Math.random() must NEVER be used for keys.
function generateSessionKey() {
  return crypto.randomBytes(KEY_BYTES);
}

// 2) Encrypt text with a 32-byte key. A NEW random IV is made for every
//    call: reusing an IV with the same key breaks GCM completely.
function encryptText(text, key) {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("hex"), tag.toString("hex"), encrypted.toString("hex")].join(":");
}

// 3) Decrypt "<iv>:<tag>:<ciphertext>". If the data was changed or the key is
//    wrong, decipher.final() THROWS. We do not catch it here: the caller must
//    decide what to do (the messages route marks the message as tampered).
function decryptText(packed, key) {
  if (typeof packed !== "string") {
    throw new Error("encrypted value must be a string");
  }
  const parts = packed.split(":");
  if (parts.length !== 3) {
    throw new Error("encrypted value has the wrong format");
  }
  const [ivHex, tagHex, dataHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const data = Buffer.from(dataHex, "hex");

  // authTagLength stops an attacker from shortening the tag to weaken the check
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

// 4) Wrap: encrypt the session key (as hex text) with the master key.
function wrapKey(sessionKey) {
  return encryptText(sessionKey.toString("hex"), getMasterKey());
}

// 5) Unwrap: decrypt with the master key and return the 32-byte Buffer.
function unwrapKey(wrapped) {
  const key = Buffer.from(decryptText(wrapped, getMasterKey()), "hex");
  if (key.length !== KEY_BYTES) {
    throw new Error("unwrapped key has the wrong length");
  }
  return key;
}

module.exports = { generateSessionKey, encryptText, decryptText, wrapKey, unwrapKey };
