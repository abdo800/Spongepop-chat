/*
 * login.js
 * ------------------------------------------------------------
 * Sends the login form to POST /api/auth/login.
 * On success the server starts a login session and sends the cookie "sid"
 * (httpOnly: this JavaScript cannot read it, the browser sends it by itself),
 * then chat.html opens. Nothing is saved in localStorage.
 */

const loginForm = document.getElementById("login-form");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const formMessage = document.getElementById("form-message");

// Helper: show a message under the form. type is "error" or "success".
function showMessage(text, type) {
  formMessage.textContent = text;
  formMessage.className = "form-message " + type;
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault(); // stop the page from reloading

  usernameInput.classList.remove("invalid");
  passwordInput.classList.remove("invalid");

  // Read the values
  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  // Basic checks (the backend checks again)
  if (username === "") {
    usernameInput.classList.add("invalid");
    showMessage("Please enter your username", "error");
    return;
  }
  if (password === "") {
    passwordInput.classList.add("invalid");
    showMessage("Please enter your password", "error");
    return;
  }

  // Send the data to the backend
  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Login failed");
    }

    // Success: the session cookie is already set, so just open the chat
    window.location.href = "chat.html";
  } catch (err) {
    showMessage(err.message, "error");
  }
});
