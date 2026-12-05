/*
 * admin.js  (Milestone 3, Task 4)
 * ------------------------------------------------------------
 * The admin panel. It uses:
 *   GET   /api/auth/me                  who am I (my own row cannot be changed)
 *   GET   /api/admin/users              all users with their roles
 *   PATCH /api/admin/users/:id/role     save a new role
 *
 * Only the admin role has the manage_users permission. Everybody else gets
 * 403 from the server, and the page just shows a message. Hiding the table is
 * only for the user's comfort: the SERVER decides who may change roles.
 */

const ROLES = ["user", "moderator", "admin"];

const userTable = document.getElementById("user-table");
const userRows = document.getElementById("user-rows");
const adminMessage = document.getElementById("admin-message");

let myId = null;

function showMessage(text, type) {
  adminMessage.textContent = text;
  adminMessage.className = "form-message " + type;
}

// Fetch JSON; 401 goes back to the login page.
async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (response.status === 401) {
    window.location.href = "index.html";
    throw new Error("Please log in");
  }
  if (!response.ok) {
    const error = new Error(data.error || "Request failed");
    error.status = response.status;
    throw error;
  }
  return data;
}

// Build one table row. Everything is added with textContent (never innerHTML),
// so a username can never inject HTML.
function buildRow(user) {
  const row = document.createElement("tr");
  const isMe = user.id === myId;

  const nameCell = document.createElement("td");
  nameCell.textContent = user.username + (isMe ? " (you)" : "");

  const roleCell = document.createElement("td");
  const select = document.createElement("select");
  select.className = "role-select";
  select.setAttribute("aria-label", "Role of " + user.username);
  ROLES.forEach((role) => {
    const option = document.createElement("option");
    option.value = role;
    option.textContent = role;
    select.appendChild(option);
  });
  select.value = user.role;
  roleCell.appendChild(select);

  const joinedCell = document.createElement("td");
  joinedCell.textContent = new Date(user.createdAt).toLocaleDateString([], {
    day: "numeric", month: "short", year: "numeric"
  });

  const saveCell = document.createElement("td");
  const save = document.createElement("button");
  save.type = "button";
  save.className = "btn btn-primary btn-small";
  save.textContent = "Save";
  saveCell.appendChild(save);

  // You cannot change your own role (the server refuses it too).
  if (isMe) {
    select.disabled = true;
    save.disabled = true;
    save.title = "You cannot change your own role";
  }

  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      const data = await request(`/api/admin/users/${user.id}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: select.value })
      });
      showMessage(`${data.user.username} is now ${data.user.role}`, "success");
    } catch (err) {
      showMessage(err.message, "error");
      select.value = user.role; // put back the role that is really saved
    } finally {
      save.disabled = false;
    }
  });

  row.append(nameCell, roleCell, joinedCell, saveCell);
  return row;
}

async function init() {
  try {
    const me = await request("/api/auth/me");
    myId = me.id;

    const data = await request("/api/admin/users");
    userRows.replaceChildren(...data.users.map(buildRow));
    userTable.hidden = false;
  } catch (err) {
    if (err.status === 403) {
      showMessage("Only admins can open this page. Ask an admin to change your role.", "error");
    } else {
      showMessage("Error: " + err.message, "error");
    }
  }
}

init();
