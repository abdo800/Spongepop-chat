/*
 * server.js
 * ------------------------------------------------------------
 * Entry point of the backend. Run it with:   npm start
 * Then open http://localhost:3000 in your browser.
 *
 * What this file does:
 *   1. creates an Express app
 *   2. lets the app read JSON request bodies
 *   3. serves the frontend files (HTML, CSS, JS) from the "frontend" folder
 *   4. connects the API routes
 *   5. starts listening on a port
 */

require("dotenv").config(); // load the settings from the .env file (Database STEP 4)

const path = require("path");
const express = require("express");

const messagesRoutes = require("./routes/messages");
const authRoutes = require("./routes/auth");
const usersRoutes = require("./routes/users");
const { testConnection } = require("./db/db");

const app = express();
const PORT = process.env.PORT || 3000;

// Read JSON bodies, and refuse very large bodies (a simple protection
// against someone sending huge requests to slow the server down).
app.use(express.json({ limit: "10kb" }));

// Serve the frontend: http://localhost:3000/ opens frontend/index.html
app.use(express.static(path.join(__dirname, "..", "frontend")));

// API routes
app.use("/api/messages", messagesRoutes); // implemented for you
app.use("/api/auth", authRoutes);         // YOUR WORK
app.use("/api/users", usersRoutes);       // list of users for the chat sidebar

// Any other /api/... path that does not exist -> 404 in JSON
app.use("/api", (req, res) => {
  res.status(404).json({ error: "endpoint not found" });
});

// Error handler: catches errors thrown inside routes (and bad JSON bodies).
// It logs the details on the server but only sends a generic message,
// so internal information is not leaked to the client.
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "invalid JSON body" });
  }
  console.error(err);
  res.status(500).json({ error: "internal server error" });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  testConnection(); // prints "Connected to PostgreSQL ..." (Database STEP 6)
});
