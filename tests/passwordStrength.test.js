/*
 * tests/passwordStrength.test.js
 * Unit tests for checkPasswordStrength().
 * Run with:  npm test
 */
const test = require("node:test");
const assert = require("node:assert");
const { checkPasswordStrength } = require("../backend/utils/passwordStrength");

// ----- weak passwords -----
test("weak: short lowercase word", () => {
  const r = checkPasswordStrength("abc");
  assert.strictEqual(r.strength, "weak");
});

test("weak: only digits", () => {
  const r = checkPasswordStrength("12345678");
  assert.strictEqual(r.strength, "weak");
  assert.strictEqual(r.score, 2); // length + digit
});

// ----- medium passwords -----
test("medium: lower + upper + digit, no special character", () => {
  const r = checkPasswordStrength("Hello1234");
  assert.strictEqual(r.strength, "medium");
  assert.strictEqual(r.score, 4);
  assert.deepStrictEqual(r.feedback, ["Add a special character (! @ # $ % ...)"]);
});

// ----- strong passwords -----
test("strong: passes all 5 rules", () => {
  const r = checkPasswordStrength("Str0ng!Pass");
  assert.strictEqual(r.strength, "strong");
  assert.strictEqual(r.score, 5);
  assert.deepStrictEqual(r.feedback, []);
});

// ----- edge cases -----
test("edge: empty string is weak with score 0", () => {
  const r = checkPasswordStrength("");
  assert.strictEqual(r.strength, "weak");
  assert.strictEqual(r.score, 0);
});

test("edge: only spaces is weak (spaces are not special characters)", () => {
  const r = checkPasswordStrength("          ");
  assert.strictEqual(r.strength, "weak");
  assert.strictEqual(r.score, 1); // only the length rule
});

test("edge: very long text (1000 characters) is rejected as weak", () => {
  const r = checkPasswordStrength("Aa1!".repeat(250));
  assert.strictEqual(r.strength, "weak");
  assert.strictEqual(r.score, 0);
});

test("edge: exactly 64 characters is allowed", () => {
  const r = checkPasswordStrength("Aa1!".repeat(16));
  assert.strictEqual(r.strength, "strong");
});

test("edge: not a string (number / undefined) is weak", () => {
  assert.strictEqual(checkPasswordStrength(12345678).strength, "weak");
  assert.strictEqual(checkPasswordStrength(undefined).strength, "weak");
});
