# SpongePop Chat

KH4021SCN Introduction to Programming. Web component of the secure chat application.

## Run it

You need Node.js 18 or newer.

```bash
npm install
npm start
```

Open http://localhost:3000 in your browser.

- `/` (index.html): login page
- `/signup.html`: signup page with password strength meter
- `/chat.html`: chat page (already works with the dummy data)

## Folder structure

```
secure-chat-starter/
├── package.json
├── .env.example              <- copy to .env when you connect the database
├── backend/
│   ├── server.js             <- Express app, serves frontend + API
│   ├── routes/
│   │   ├── messages.js       <- GIVEN: GET and POST /api/messages
│   │   └── auth.js           <- TODO: signup, login, password-strength
│   ├── utils/
│   │   └── passwordStrength.js  <- TODO: backend strength checker
│   ├── data/
│   │   └── dummyData.js      <- fake users and messages (Stage 2)
│   └── db/
│       └── db.js             <- step-by-step PostgreSQL connection guide
└── frontend/
    ├── index.html            <- login page
    ├── signup.html           <- signup page + strength meter
    ├── chat.html             <- chat UI
    ├── css/style.css         <- base styles, some TODOs
    └── js/
        ├── chat.js           <- GIVEN: uses the two message endpoints
        ├── login.js          <- TODO
        └── signup.js         <- TODO: live strength meter + submit
```

## What is given

The two REST API endpoints are fully implemented:

| Method | URL | Body | Success | Errors |
|---|---|---|---|---|
| GET | `/api/messages` | none (optional `?limit=20`) | 200 `{ count, messages }` | 400 bad limit |
| POST | `/api/messages` | `{ "sender": "omar", "text": "Hi" }` | 201 `{ message }` | 400 invalid input, 404 unknown sender |

Try them without the browser:

```bash
curl http://localhost:3000/api/messages
curl -X POST http://localhost:3000/api/messages -H "Content-Type: application/json" -d '{"sender":"omar","text":"Hello"}'
```

## What you must do

Search the project for `TODO` to find every task.

1. **Frontend**: complete the login, signup and chat pages (HTML/CSS), and make them your own design.
2. **Password strength checker (frontend)**: live meter in `frontend/js/signup.js`.
3. **Password strength validation (backend)**: `backend/utils/passwordStrength.js` and the endpoint in `backend/routes/auth.js`.
4. **Signup and login**: endpoints in `backend/routes/auth.js` and the matching frontend code.
5. **Tests**: unit tests for your password strength checker and your endpoints (needed for your report's unit test table).
6. **Database (Stage 3)**: submit your schema. When you are ready to connect PostgreSQL, follow the steps in `backend/db/db.js`.

## Security rules used in this starter

- Validate every input on the **backend**, even if the frontend already checked it.
- Use `textContent`, never `innerHTML`, for user content (prevents XSS).
- Use parameterized queries (`$1, $2`) for SQL (prevents SQL injection).
- Keep passwords and secrets in `.env`, never in code or on GitHub.
- Send generic error messages to the client; log details on the server.

## Database (PostgreSQL)

The app now stores users and messages in PostgreSQL instead of dummy data.

1. In pgAdmin 4 create a database called `secure_chat`.
2. Open Tools -> Query Tool on it and run `database/schema.sql`.
3. Copy `.env.example` to `.env` and put your PostgreSQL password in `DB_PASSWORD`.
4. `npm install`
5. `npm run seed` adds the demo users (admin, mariam, omar) and 3 messages.
6. `npm start` should print `Connected to PostgreSQL at ...`

Demo logins: `admin / Admin@1234`, `mariam / Mariam@1234`, `omar / Omar@1234`.

Passwords are stored as bcrypt hashes (package `bcryptjs`). Run `npm test` to run the unit tests (the database must be running).

## Characters

The pictures on the pages are transparent PNG files in `frontend/images/characters/` (1.png to 12.png). To change one, replace the file with another PNG of the same number. The README.txt in that folder says which number is used where.
