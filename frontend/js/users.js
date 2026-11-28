/*
 * users.js
 * ------------------------------------------------------------
 * Fills the "Users" list in the chat sidebar from GET /api/users
 * (the users table in the database) and refreshes it every 10 seconds,
 * so people who sign up show up without reloading the page.
 */

const userListElement = document.getElementById("user-list");
const loggedInUser = localStorage.getItem("username");
const USERS_REFRESH_MS = 10000;

// Build the list items from the data the server sent.
// textContent (never innerHTML) so a username can never inject HTML.
function showUsers(users) {
  userListElement.replaceChildren();

  users.forEach((user) => {
    const item = document.createElement("li");
    item.className = "user-item";
    if (user.username === loggedInUser) {
      item.classList.add("me");
    }

    const name = document.createElement("span");
    name.className = "user-name";
    name.textContent = user.username;

    const role = document.createElement("span");
    role.className = "role-badge";
    role.textContent = user.role;

    item.appendChild(name);
    item.appendChild(role);
    userListElement.appendChild(item);
  });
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

loadUsers();
setInterval(loadUsers, USERS_REFRESH_MS);
