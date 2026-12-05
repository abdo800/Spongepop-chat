/*
 * server.js
 * ------------------------------------------------------------
 * Entry point of the backend. Run it with:   npm start
 *
 * What this file does:
 *   1. loads the secrets from .env and stops with a clear message if one is missing
 *   2. creates the Express app and the login sessions (cookie "sid")
 *   3. serves the frontend files and connects the API routes
 *   4. turns errors into short JSON answers (details stay in the server log)
 *   5. starts HTTPS if certs/key.pem and certs/cert.pem exist, otherwise HTTP
 */

require("dotenv").config(); // load the settings from the .env file

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const express = require("express");
const session = require("express-session");

// 1) Required settings. Fail early with a clear message, not later with a
//    confusing error in the middle of a request.
const REQUIRED_ENV = [
  "DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD",
  "SESSION_SECRET", "MASTER_KEY"
];
const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error("Missing values in .env: " + missing.join(", "));
  console.error("Copy .env.example to .env and fill in every value.");
  process.exit(1);
}
if (!/^[0-9a-fA-F]{64}$/.test(process.env.MASTER_KEY)) {
  console.error("MASTER_KEY must be 64 hex characters (32 bytes). See .env.example.");
  process.exit(1);
}

const authRoutes = require("./routes/auth");
const messagesRoutes = require("./routes/messages");
const directRoutes = require("./routes/direct");
const usersRoutes = require("./routes/users");
const adminRoutes = require("./routes/admin");
const { testConnection } = require("./db/db");

const PORT = process.env.PORT || 3000;
const KEY_FILE = path.join(__dirname, "..", "certs", "key.pem");
const CERT_FILE = path.join(__dirname, "..", "certs", "cert.pem");

// HTTPS is used when BOTH certificate files exist and this file is started
// directly (npm start). When the tests load the app, they use plain HTTP.
const useHttps =
  require.main === module && fs.existsSync(KEY_FILE) && fs.existsSync(CERT_FILE);

const app = express();

// Read JSON bodies, and refuse very large bodies (simple protection against
// someone sending huge requests to slow the server down).
app.use(express.json({ limit: "10kb" }));

// Login sessions. The server keeps the user data; the browser only gets a
// random id in the cookie "sid".
//   httpOnly : page JavaScript cannot read the cookie (limits XSS damage)
//   sameSite : "strict" -> the cookie is not sent from other websites (CSRF)
//   secure   : only sent over HTTPS (when HTTPS is on)
//   maxAge   : the login expires after one hour
// Note: the default session store keeps sessions in memory, so everybody is
// logged out when the server restarts. That is fine for coursework.
app.use(
  session({
    name: "sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false, // no cookie until somebody logs in
    cookie: {
      httpOnly: true,
      sameSite: "strict",
      secure: useHttps,
      maxAge: 60 * 60 * 1000
    }
  })
);

// Serve the frontend: http://localhost:3000/ opens frontend/index.html
app.use(express.static(path.join(__dirname, "..", "frontend")));

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/messages", messagesRoutes);
app.use("/api/direct", directRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/admin", adminRoutes);

// Any other /api/... path that does not exist -> 404 in JSON
app.use("/api", (req, res) => {
  res.status(404).json({ error: "endpoint not found" });
});

// Error handler: catches errors thrown inside routes (and bad JSON bodies).
// It logs the details on the server but only sends a short generic message,
// so internal information is not leaked to the client.
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "invalid JSON body" });
  }
  if (err.status === 501) {
    // A TODO function that is not written yet (see utils/errors.js)
    return res.status(501).json({ error: "not implemented" });
  }
  console.error(err);
  res.status(500).json({ error: "internal server error" });
});

function start() {
  const onListening = () => {
    const scheme = useHttps ? "https" : "http";
    console.log(`Server running at ${scheme}://localhost:${PORT}`);
    if (!useHttps) {
      console.log("HTTPS is off (no certs/key.pem and certs/cert.pem). See README.");
    }
    testConnection(); // prints "Connected to PostgreSQL ..."
  };

  if (useHttps) {
    const options = { key: fs.readFileSync(KEY_FILE), cert: fs.readFileSync(CERT_FILE) };
    https.createServer(options, app).listen(PORT, onListening);
  } else {
    http.createServer(app).listen(PORT, onListening);
  }
}

if (require.main === module) {
  start();
}

module.exports = app; // the tests use the real app
