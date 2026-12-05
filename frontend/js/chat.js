/*
 * chat.js
 * ------------------------------------------------------------
 * The chat page. It talks to these endpoints (all need a login):
 *   GET    /api/auth/me                     who am I, and what may I do?
 *   GET    /api/messages?after=<id>         group chat (polling every 3 seconds)
 *   POST   /api/messages                    send to the group chat
 *   DELETE /api/messages/:id                moderators and admins only
 *   GET    /api/direct?with=<user>&after=   one-to-one chat
 *   POST   /api/direct                      send to one user
 *   POST   /api/auth/logout
 *
 * The browser never says who it is: the server knows from the session cookie
 * "sid". The page only uses the permissions from /api/auth/me to decide what
 * to SHOW. The server checks every request again, so hiding a button is not
 * security.
 */

const messagesBox = document.getElementById("messages");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const statusLabel = document.getElementById("status");
const currentUserLabel = document.getElementById("current-user");
const roleBadge = document.getElementById("role-badge");
const adminLink = document.getElementById("admin-link");
const logoutBtn = document.getElementById("logout-btn");
const chatTitle = document.getElementById("chat-title");
const groupItem = document.getElementById("group-item");

const POLL_MS = 3000;

let currentUser = null;      // filled from /api/auth/me
let permissions = [];        // e.g. ["read_messages", "send_message"]
let activeChat = null;       // null = group chat, otherwise the other user's name
let lastId = 0;              // id of the newest message on the screen
let shownCount = 0;

// Fetch JSON. A 401 means the login expired: go back to the login page.
async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();

  if (response.status === 401) {
    window.location.href = "index.html";
    throw new Error("Please log in");
  }
  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

function can(permission) {
  return permissions.includes(permission);
}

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
  bubble.dataset.id = message.id;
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

  // Delete button: group chat only, and only with delete_any_message.
  if (activeChat === null && can("delete_any_message")) {
    const del = document.createElement("button");
    del.type = "button";
    del.className = "message-delete";
    del.textContent = "Delete";
    del.addEventListener("click", () => deleteMessage(message.id, bubble));
    meta.appendChild(del);
  }

  const text = document.createElement("p");
  text.className = "message-text";

  if (message.tampered) {
    // The stored text was changed (or the key is wrong): show a warning, not the text.
    bubble.classList.add("tampered");
    text.classList.add("message-warning");
    text.textContent = "⚠ This message was changed after it was sent, so it cannot be shown.";
  } else {
    text.textContent = message.text;
  }

  bubble.append(meta, text);
  messagesBox.appendChild(bubble);
}

function scrollToBottom() {
  messagesBox.scrollTop = messagesBox.scrollHeight;
}

function showCount() {
  statusLabel.textContent = `${shownCount} messages`;
}

// Highlight the open conversation in the sidebar (data-chat="" is the group chat).
function updateActiveItem() {
  document.querySelectorAll(".user-item[data-chat]").forEach((item) => {
    item.classList.toggle("active", item.dataset.chat === (activeChat || ""));
  });
}

// Open the group chat (null) or a one-to-one chat (username)
function selectChat(name) {
  if (name === currentUser) return; // cannot chat with yourself
  activeChat = name || null;
  lastId = 0;
  shownCount = 0;
  chatTitle.textContent = activeChat ? "💬 " + activeChat : "🌊 General";
  messageInput.placeholder = activeChat
    ? "Message " + activeChat + "..."
    : "Blow a bubble... type a message";
  messagesBox.replaceChildren();
  statusLabel.textContent = "Loading...";
  updateActiveItem();
  loadMessages(false);
  messageInput.focus();
}

// Load messages newer than lastId (the first call with lastId 0 returns the
// last 50). silent = true is the automatic refresh: no error text on failure.
async function loadMessages(silent) {
  const chatAtRequest = activeChat;
  const params = new URLSearchParams();
  if (chatAtRequest) params.set("with", chatAtRequest);
  params.set("after", String(lastId));
  params.set("limit", "50");
  const url = (chatAtRequest ? "/api/direct?" : "/api/messages?") + params;

  try {
    const data = await request(url);
    // The user opened another chat while we were waiting: ignore this answer.
    if (chatAtRequest !== activeChat) return;

    if (lastId === 0) {
      messagesBox.replaceChildren();
      shownCount = 0;
    }
    if (data.messages.length > 0) {
      data.messages.forEach(renderMessage);
      shownCount += data.messages.length;
      lastId = data.messages[data.messages.length - 1].id;
      scrollToBottom();
    }
    showCount();
  } catch (err) {
    if (!silent) statusLabel.textContent = "Error: " + err.message;
  }
}

// DELETE /api/messages/:id (moderator or admin)
async function deleteMessage(id, bubble) {
  if (!window.confirm("Delete this message for everyone?")) return;
  try {
    await request(`/api/messages/${id}`, { method: "DELETE" });
    bubble.remove();
    shownCount = Math.max(0, shownCount - 1);
    showCount();
  } catch (err) {
    statusLabel.textContent = "Error: " + err.message;
  }
}

// POST /api/messages (group) or POST /api/direct (one to one).
// There is no "sender" field: the server takes it from the session.
async function sendMessage(text) {
  const url = activeChat ? "/api/direct" : "/api/messages";
  const body = activeChat ? { recipient: activeChat, text } : { text };

  return request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault(); // stop the page from reloading

  const text = messageInput.value.trim();
  if (text === "") return;

  try {
    const chatAtSend = activeChat;
    await sendMessage(text);
    messageInput.value = "";
    if (chatAtSend !== activeChat) return; // switched chats meanwhile
    await loadMessages(false);             // shows our message (and any new ones) in order
  } catch (err) {
    statusLabel.textContent = "Error: " + err.message;
  }
});

// Logout: the server ends the chat session and the login session
logoutBtn.addEventListener("click", async () => {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } finally {
    window.location.href = "index.html";
  }
});

// Clicking (or pressing Enter on) the General item opens the group chat.
groupItem.addEventListener("click", () => selectChat(null));
groupItem.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    selectChat(null);
  }
});

// Start: ask who is logged in FIRST, then load the history and start polling.
async function init() {
  const me = await request("/api/auth/me");
  currentUser = me.username;
  permissions = me.permissions;

  currentUserLabel.textContent = me.username;
  roleBadge.textContent = me.role;
  roleBadge.className = "role-badge role-" + me.role;
  roleBadge.hidden = false;
  adminLink.hidden = !can("manage_users");

  if (can("send_message")) {
    messageInput.disabled = false;
  } else {
    messageInput.placeholder = "You are not allowed to send messages";
  }

  await loadMessages(false);
  setInterval(() => loadMessages(true), POLL_MS); // only fetches NEW messages (?after=lastId)
}

// users.js waits for this promise before it builds the user list.
const chatReady = init().catch((err) => {
  statusLabel.textContent = "Error: " + err.message;
  throw err;
});
