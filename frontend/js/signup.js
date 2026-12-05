/*
 * signup.js
 * ------------------------------------------------------------
 * PART A: Frontend password strength checker (live, while typing)
 * PART B: Submit the signup form to the backend
 *
 * The rules here are the SAME as backend/utils/passwordStrength.js,
 * so both sides always agree.
 *
 * Why check the password on BOTH sides?
 *   - Frontend check: fast feedback for the user (better UX).
 *   - Backend check: real security, because anyone can skip the browser
 *     and send requests directly (Postman, curl, a script ...).
 */

const signupForm = document.getElementById("signup-form");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const confirmInput = document.getElementById("confirm-password");
const strengthMeter = document.getElementById("strength-meter");
const strengthFill = document.getElementById("strength-bar-fill");
const strengthText = document.getElementById("strength-text");
const strengthFeedback = document.getElementById("strength-feedback");
const formMessage = document.getElementById("form-message");

const MIN_LENGTH = 8;
const MAX_LENGTH = 64;
// Same username rule as the backend: 3-20 letters, digits or underscore
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

function showMessage(text, type) {
  formMessage.textContent = text;
  formMessage.className = "form-message " + type;
}

// Remove the red "invalid" border from every input
function clearInvalid() {
  [usernameInput, passwordInput, confirmInput].forEach((input) => {
    input.classList.remove("invalid");
  });
}

// ---------- PART A: strength checker ----------

// Check the password against the 5 rules.
// Returns { score, strength, feedback } like the backend function.
function checkPasswordStrength(password) {
  if (password.length > MAX_LENGTH) {
    return { score: 0, strength: "weak", feedback: [`Use at most ${MAX_LENGTH} characters`] };
  }

  let score = 0;
  const feedback = [];

  if (password.length >= MIN_LENGTH) score++;
  else feedback.push(`Use at least ${MIN_LENGTH} characters`);

  if (/[a-z]/.test(password)) score++;
  else feedback.push("Add a lowercase letter (a-z)");

  if (/[A-Z]/.test(password)) score++;
  else feedback.push("Add an uppercase letter (A-Z)");

  if (/[0-9]/.test(password)) score++;
  else feedback.push("Add a digit (0-9)");

  if (/[^A-Za-z0-9\s]/.test(password)) score++;
  else feedback.push("Add a special character (! @ # $ % ...)");

  let strength = "weak";
  if (score === 5) strength = "strong";
  else if (score >= 3) strength = "medium";

  return { score, strength, feedback };
}

// Update the meter on the page
function updateMeter(password) {
  // Empty field: reset the meter
  if (password === "") {
    strengthFill.style.width = "0%";
    strengthMeter.className = "strength-meter";
    strengthText.textContent = "Strength: -";
    strengthFeedback.replaceChildren();
    return;
  }

  const result = checkPasswordStrength(password);

  strengthFill.style.width = (result.score / 5) * 100 + "%";
  strengthMeter.className = "strength-meter " + result.strength;
  strengthText.textContent =
    "Strength: " + result.strength.charAt(0).toUpperCase() + result.strength.slice(1);

  // One <li> per missing rule (textContent, never innerHTML)
  strengthFeedback.replaceChildren();
  result.feedback.forEach((tip) => {
    const item = document.createElement("li");
    item.textContent = tip;
    strengthFeedback.appendChild(item);
  });
}

passwordInput.addEventListener("input", () => {
  updateMeter(passwordInput.value);
});

// ---------- PART B: submit the form ----------

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault(); // stop the page from reloading
  clearInvalid();

  const username = usernameInput.value.trim();
  const password = passwordInput.value;
  const confirmPassword = confirmInput.value;

  // Checks in the browser (the backend checks everything again)
  if (!USERNAME_PATTERN.test(username)) {
    usernameInput.classList.add("invalid");
    showMessage("Username must be 3-20 characters: letters, digits or underscore", "error");
    return;
  }
  if (checkPasswordStrength(password).strength === "weak") {
    passwordInput.classList.add("invalid");
    showMessage("Your password is too weak. Follow the tips under the meter.", "error");
    return;
  }
  if (password !== confirmPassword) {
    confirmInput.classList.add("invalid");
    showMessage("Passwords do not match", "error");
    return;
  }

  // Send the data to the backend
  try {
    const response = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    const data = await response.json();

    // 409 = the username is already taken
    if (response.status === 409) {
      usernameInput.classList.add("invalid");
      throw new Error("That username is already taken. Please choose another one.");
    }
    if (!response.ok) {
      throw new Error(data.error || "Signup failed");
    }

    showMessage("Account created! Redirecting to login...", "success");
    setTimeout(() => {
      window.location.href = "index.html";
    }, 1500);
  } catch (err) {
    showMessage(err.message, "error");
  }
});
