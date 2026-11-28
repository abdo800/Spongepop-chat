/*
 * utils/passwordStrength.js
 * ------------------------------------------------------------
 * The BACKEND password strength checker.
 *
 * The frontend (frontend/js/signup.js) uses the SAME rules to give instant
 * feedback while typing. This backend version is the one that really matters,
 * because the backend cannot trust anything the browser sends.
 *
 * THE 5 RULES (each rule passed = 1 point):
 *   1. at least 8 characters      -> short passwords are quick to guess
 *   2. one lowercase letter (a-z) -> bigger set of possible characters
 *   3. one uppercase letter (A-Z) -> bigger set of possible characters
 *   4. one digit (0-9)            -> bigger set of possible characters
 *   5. one special character      -> bigger set of possible characters
 *                                    (anything that is not a letter, digit or space)
 *
 * EXTRA LIMIT: at most 64 characters. Without a limit someone could send a
 * huge password to slow the server down.
 *
 * STRENGTH LEVELS (from the score):
 *   score 0 to 2 -> "weak"
 *   score 3 to 4 -> "medium"
 *   score 5      -> "strong"
 *
 * Return value:
 *   { score: 0..5, strength: "weak" | "medium" | "strong", feedback: [ ... ] }
 */

const MIN_LENGTH = 8;
const MAX_LENGTH = 64;

function checkPasswordStrength(password) {
  // Anything that is not a text (undefined, number, null ...) is weak.
  if (typeof password !== "string") {
    return { score: 0, strength: "weak", feedback: ["Password must be text"] };
  }

  // Too long: reject it before doing any other work.
  if (password.length > MAX_LENGTH) {
    return {
      score: 0,
      strength: "weak",
      feedback: [`Use at most ${MAX_LENGTH} characters`]
    };
  }

  let score = 0;
  const feedback = []; // what the user still needs to fix

  // Rule 1: length
  if (password.length >= MIN_LENGTH) {
    score++;
  } else {
    feedback.push(`Use at least ${MIN_LENGTH} characters`);
  }

  // Rule 2: lowercase letter
  if (/[a-z]/.test(password)) {
    score++;
  } else {
    feedback.push("Add a lowercase letter (a-z)");
  }

  // Rule 3: uppercase letter
  if (/[A-Z]/.test(password)) {
    score++;
  } else {
    feedback.push("Add an uppercase letter (A-Z)");
  }

  // Rule 4: digit
  if (/[0-9]/.test(password)) {
    score++;
  } else {
    feedback.push("Add a digit (0-9)");
  }

  // Rule 5: special character (not a letter, digit or space)
  if (/[^A-Za-z0-9\s]/.test(password)) {
    score++;
  } else {
    feedback.push("Add a special character (! @ # $ % ...)");
  }

  // Turn the score into a strength level
  let strength = "weak";
  if (score === 5) {
    strength = "strong";
  } else if (score >= 3) {
    strength = "medium";
  }

  return { score, strength, feedback };
}

module.exports = { checkPasswordStrength, MIN_LENGTH, MAX_LENGTH };
