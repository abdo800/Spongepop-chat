# SpongePop Chat

KH4021SCN Introduction to Programming. Secure chat web application (Milestone 3).

What it does: sign up and log in (bcrypt hashes, login sessions), a group chat and one-to-one chats,
three privilege levels (user, moderator, admin), an admin panel, and **every message encrypted** with
a one-time key per chat session.

## Run it

You need Node.js 18 or newer, and PostgreSQL with pgAdmin 4.

1. `npm install`
2. Copy `.env.example` to `.env` and fill in **every** value. Make `SESSION_SECRET` and `MASTER_KEY` with
   this command (run it twice, one result for each):

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. In pgAdmin 4 create a database called `secure_chat`, open Tools -> Query Tool on it, and run these files **in this order**:
   1. `backend/db/reset.sql` only if the database still has older tables, for example Stage 2 or an earlier version of this project (it **deletes** every table)
   2. `backend/db/schema.sql` (creates the three tables)
4. `npm start`. You should see `Server running at http://localhost:3000` and `Connected to PostgreSQL`.
5. Open http://localhost:3000, sign up, then make yourself admin in pgAdmin:

   ```sql
   UPDATE users SET role = 'admin' WHERE username = 'your_username';
   ```

   (Optional demo data: `npm run seed:demo` creates `admin / Admin@1234`, `mariam / Mariam@1234` (moderator) and
   `omar / Omar@1234` with three encrypted messages. Delete those users before you show a real deployment.)

6. `npm test` runs all the tests (PostgreSQL must be running and `.env` filled in).

The server stops at start-up with a clear message if a value in `.env` is missing.

### Turn on HTTPS (recommended)

```bash
openssl req -x509 -newkey rsa:2048 -nodes -keyout certs/key.pem -out certs/cert.pem -days 365 -subj "/CN=localhost"
```

Restart the server. When both files exist it starts on https://localhost:3000 and the session cookie is only sent
over HTTPS. The browser warns that the certificate is self-signed: click Advanced, then Proceed to localhost.
Never commit `key.pem` (it is in `.gitignore`).

## Pages

- `/` (index.html): login
- `/signup.html`: signup with password strength meter
- `/chat.html`: group chat (General) and direct messages; role badge; Delete buttons for moderators and admins; Admin panel link for admins
- `/admin.html`: admin panel (list users, change roles)

## API

All chat endpoints need a login (cookie `sid`): **401** if not logged in, **403** without the permission.
The sender is always the logged-in user (from the session), never a field in the request.

| Method | URL | Permission | Success | Errors |
|---|---|---|---|---|
| POST | `/api/auth/password-strength` | none | 200 `{ score, strength, feedback }` | 400 |
| POST | `/api/auth/signup` | none | 201 `{ user }` | 400 invalid or weak, 409 name taken |
| POST | `/api/auth/login` | none | 200 `{ id, username, role }` | 400, 401 (one generic message) |
| POST | `/api/auth/logout` | login | 200 (chat session ends) | 401 |
| GET | `/api/auth/me` | login | 200 `{ id, username, role, permissions }` | 401 |
| GET | `/api/messages?after=0&limit=50` | `read_messages` | 200 `{ count, messages }` | 400 bad after/limit |
| POST | `/api/messages` `{ text }` | `send_message` | 201 `{ message }` | 400 |
| DELETE | `/api/messages/:id` | `delete_any_message` | 200 `{ deleted }` | 400, 404 |
| GET | `/api/direct?with=omar&after=0&limit=50` | `read_messages` | 200 `{ count, messages }` | 400, 404 unknown user |
| POST | `/api/direct` `{ recipient, text }` | `send_message` | 201 `{ message }` | 400, 404 |
| GET | `/api/users` | login | 200 `{ count, users }` (username and role only) | 401 |
| GET | `/api/admin/users` | `manage_users` | 200 `{ count, users }` | 403 |
| PATCH | `/api/admin/users/:id/role` `{ role }` | `manage_users` | 200 `{ user }` | 400 unknown role / own role, 404 |

`after=0` returns the last `limit` messages (first page load); `after=<id>` returns only newer ones (the 3-second polling).
A message that no longer decrypts is returned with `tampered: true` and no text, and the page shows a warning.

### RBAC (the table is in `backend/utils/permissions.js`)

| Permission | user | moderator | admin |
|---|---|---|---|
| read_messages | yes | yes | yes |
| send_message | yes | yes | yes |
| delete_any_message | no | yes | yes |
| manage_users | no | no | yes |

The user's **role** is read from the database on **every request** and its permissions are looked up in `utils/permissions.js`, so a role change applies at once and nothing the browser sends is trusted.

## How a message is encrypted

1. The first time a user sends a message after login, `utils/chatSession.js` creates a random 32-byte **session key**
   (`generateSessionKey`), wraps it with `MASTER_KEY` (`wrapKey`) and stores only the wrapped key in `chat_sessions`.
2. Each message is encrypted with AES-256-GCM (`encryptText`) and saved as `iv:tag:ciphertext`.
3. Reading unwraps each message's session key and decrypts it. If the stored text was changed, AES-GCM detects it.
4. Logout ends the chat session; the next login gets a new key.

If you lose `MASTER_KEY`, old messages can never be decrypted.

## Folder structure

```
secure-chat-starter/
├── package.json
├── .env.example               <- copy to .env and fill in every value
├── certs/                     <- key.pem and cert.pem for HTTPS (not committed)
├── backend/
│   ├── server.js              <- .env check, sessions, HTTPS, routes, error handler
│   ├── db/  db.js  schema.sql  reset.sql  seed.js (demo users)
│   ├── models/                <- ALL the SQL (users, chat sessions, messages: group and direct)
│   ├── middleware/auth.js     <- requireLogin, hasPermission, requirePermission
│   ├── routes/                <- auth, messages, direct, users, admin
│   └── utils/                 <- crypto, permissions, chatSession, passwordStrength, paging, errors
├── frontend/                  <- index, signup, chat and admin pages, css, js
└── tests/                     <- crypto, passwordStrength, auth, rbac, admin, messages, direct, users
```

## Security rules used

- SQL injection: parameterized queries (`$1, $2`) only, and only in `models/`.
- Passwords: bcrypt hashes (cost 12), never stored, logged or returned. One generic login error.
- Sessions: new session id at login, cookie `httpOnly`, `sameSite=strict`, `secure` over HTTPS, 1 hour.
- Every permission is checked by the backend; hiding a button is not security. Fail closed.
- XSS: user content is shown with `textContent`, never `innerHTML`.
- Secrets (`MASTER_KEY`, `SESSION_SECRET`, database password, `key.pem`) stay out of GitHub.
- Short generic error messages to the client; details only in the server log.

## Design notes for your report

- **Database design**: three tables. `users` holds the role (limited to user, moderator, admin by a CHECK), `chat_sessions` holds the wrapped one-time keys, and `messages` holds both chats: `recipient_id` empty means the group chat, filled means a private message. Every group query filters on `recipient_id IS NULL`, and delete only matches group messages, so private messages never leak into the group chat and moderators cannot delete them.
- **Permissions in code**: what each role may do is a small fixed table in `utils/permissions.js`. The role itself is still read from the database on every request. Trade-off: changing a permission needs a code change and a restart.
- **Hard delete**: a deleted message is removed for good. A soft delete would keep an audit trail but also the encrypted text.
- **Permissions from the database on every request**: a role change (or a deleted account) applies immediately; a session never carries stale rights.
- **Own role is protected**: an admin cannot change their own role, so the last admin cannot lock everyone out.
- **Passwords with `bcryptjs`**: same bcrypt algorithm and hash format as the `bcrypt` package, but pure JavaScript, so there is nothing to compile.
- **Sessions are kept in memory** (express-session default): everybody is logged out when the server restarts. A real deployment would use a database session store.

## Characters

The pictures on the pages are transparent PNG files in `frontend/images/characters/` (1.png to 12.png). To change one, replace the file with another PNG of the same number. The README.txt in that folder says which number is used where.
