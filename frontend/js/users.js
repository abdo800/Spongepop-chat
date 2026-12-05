/*
 * users.js
 * ------------------------------------------------------------
 * Fills the "Users" list in the chat sidebar from GET /api/users
 * (the users table in the database; login required) and refreshes it every 10 seconds,
 * so people who sign up show up without reloading the page.
 */

const userListElement = document.getElementById("user-list");
const USERS_REFRESH_MS = 10000;

// Build the list items from the data the server sent.
// textContent (never innerHTML) so a username can never inject HTML.
function showUsers(users) {
  userListElement.replaceChildren();

  users.forEach((user) => {
    const item = document.createElement("li");
    item.className = "user-item";
    item.dataset.chat = user.username;
    if (user.username === currentUser) { // currentUser comes from chat.js (GET /api/auth/me)
      item.classList.add("me");
    } else {
      // Click (or Enter) on another user opens a one-to-one chat with them.
      item.classList.add("clickable");
      item.tabIndex = 0;
      item.setAttribute("role", "button");
      item.title = "Chat with " + user.username;
      item.addEventListener("click", () => selectChat(user.username));
      item.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectChat(user.username);
        }
      });
    }

    const name = document.createElement("span");
    name.className = "user-name";
    name.textContent = user.username;

    const role = document.createElement("span");
    role.className = "role-badge role-" + user.role;
    role.textContent = user.role;

    item.appendChild(name);
    item.appendChild(role);
    userListElement.appendChild(item);
  });

  updateActiveItem(); // keep the open chat highlighted after a refresh
}

async function loadUsers() {
  try {
    const response = await fetch("/api/users");
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not load users");
    }

    showUsers(data.users);
  } catch (err) {
    // If a refresh fails, keep showing the list we already have.
    console.error("Users:", err.message);
  }
}

// Wait until chat.js knows who is logged in (it calls GET /api/auth/me first).
chatReady
  .then(() => {
    loadUsers();
    setInterval(loadUsers, USERS_REFRESH_MS);
  })
  .catch(() => {}); // not logged in: chat.js is already going back to the login page
