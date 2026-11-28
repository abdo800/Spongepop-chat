/*
 * chat.js
 * ------------------------------------------------------------
 * GIVEN CODE: connects the chat page to the two implemented endpoints.
 *   GET  /api/messages  -> load and display the chat history
 *   POST /api/messages  -> send a new message
 *
 * Study how fetch(), async/await, status codes and error handling are used
 * here, then use the same pattern in login.js and signup.js.
 */

// Who is sending? After YOU implement login, login.js saves the username in
// localStorage. Until then we fall back to "omar", one of the dummy users.
const currentUser = localStorage.getItem("username") || "omar";

const messagesBox = document.getElementById("messages");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const statusLabel = document.getElementById("status");
const currentUserLabel = document.getElementById("current-user");
const logoutBtn = document.getElementById("logout-btn");

currentUserLabel.textContent = currentUser;

// Turn an ISO date string into a short time like "09:02"
function formatTime(isoString) {
  return new Date(isoString).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// Build one message bubble.
// SECURITY: we use textContent, NOT innerHTML. If a user sends
// "<img src=x onerror=alert(1)>", textContent shows it as plain text,
// while innerHTML would RUN it (Cross-Site Scripting, XSS).
function renderMessage(message) {
  const bubble = document.createElement("div");
  bubble.className = "message";
  if (message.sender === currentUser) {
    bubble.classList.add("mine");
  }

  const meta = document.createElement("div");
  meta.className = "message-meta";

  const sender = document.createElement("span");
  sender.className = "message-sender";
  sender.textContent = message.sender;

  const time = document.createElement("time");
  time.dateTime = message.sent_at;
  time.textContent = formatTime(message.sent_at);

  meta.append(sender, time);

  const text = document.createElement("p");
  text.className = "message-text";
  text.textContent = message.text;

  bubble.append(meta, text);
  messagesBox.appendChild(bubble);
}

function scrollToBottom() {
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

// GET /api/messages
async function loadMessages() {
  try {
    const response = await fetch("/api/messages");
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not load messages");
    }

    messagesBox.replaceChildren(); // clear old bubbles
    data.messages.forEach(renderMessage);
    scrollToBottom();
    statusLabel.textContent = `${data.count} messages`;
  } catch (err) {
    statusLabel.textContent = "Error: " + err.message;
  }
}

// POST /api/messages
async function sendMessage(text) {
  const response = await fetch("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sender: currentUser, text })
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Could not send message");
  }
  return data.message;
}

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault(); // stop the page from reloading

  const text = messageInput.value.trim();
  if (text === "") return;

  try {
    const saved = await sendMessage(text);
    renderMessage(saved);
    scrollToBottom();
    messageInput.value = "";
    statusLabel.textContent = "Sent";
  } catch (err) {
    statusLabel.textContent = "Error: " + err.message;
  }
});

// Logout: forget the saved username and go back to the login page
logoutBtn.addEventListener("click", () => {
  localStorage.removeItem("username");
  window.location.href = "index.html";
});

// Load the history when the page opens.
// (Stage 2 uses HTTP, so new messages from OTHER users only appear after a
//  reload. Your socket client/server from Stage 1 is what makes chat live.)
loadMessages();
