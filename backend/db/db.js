/*
 * db/db.js
 * ============================================================
 * HOW TO CONNECT THE BACKEND TO POSTGRESQL (step by step)
 * ============================================================
 * Right now the app uses dummy data (backend/data/dummyData.js), which is
 * allowed in Stage 2. Follow these steps when you are ready to use the real
 * database. Nothing in this file runs until you uncomment it.
 *
 * ------------------------------------------------------------
 * STEP 1: Create the database in pgAdmin 4
 * ------------------------------------------------------------
 *   1. Open pgAdmin 4 and connect to your server (usually "PostgreSQL 16"
 *      or similar) using the password you chose when installing PostgreSQL.
 *   2. Right click "Databases" -> Create -> Database...
 *   3. Name it:  secure_chat   -> Save.
 *   4. Select secure_chat, open Tools -> Query Tool, and create your tables
 *      using YOUR schema from Stage 3 (CREATE TABLE ...).
 *   5. Insert one or two test rows (INSERT INTO ...) and check them with
 *      SELECT * FROM <table>;
 *
 * ------------------------------------------------------------
 * STEP 2: Install the PostgreSQL driver for Node.js
 * ------------------------------------------------------------
 *   In the project folder (where package.json is) run:
 *
 *       npm install pg dotenv
 *
 *   - pg      : lets JavaScript talk to PostgreSQL
 *   - dotenv  : loads secret settings from a .env file into process.env
 *
 * ------------------------------------------------------------
 * STEP 3: Put your connection settings in a .env file
 * ------------------------------------------------------------
 *   1. Copy .env.example and rename the copy to  .env
 *   2. Fill in DB_PASSWORD with your own PostgreSQL password.
 *   3. Check that .env is listed in .gitignore.
 *      SECURITY: passwords must NEVER be written inside the code or pushed
 *      to GitHub. Anyone who reads your repo could log into your database.
 *
 * ------------------------------------------------------------
 * STEP 4: Load .env at the very top of backend/server.js
 * ------------------------------------------------------------
 *   Add this as the FIRST line of server.js:
 *
 *       require("dotenv").config();
 *
 * ------------------------------------------------------------
 * STEP 5: Create a connection pool (uncomment the code below)
 * ------------------------------------------------------------
 *   A "pool" keeps a few open connections ready and reuses them, which is
 *   faster than opening a new connection for every request.
 */

const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD
});

/*
 * ------------------------------------------------------------
 * STEP 6: Test the connection
 * ------------------------------------------------------------
 *   Uncomment testConnection, then call it once from server.js after
 *   app.listen(...):
 *
 *       const { testConnection } = require("./db/db");
 *       testConnection();
 *
 *   Run "npm start". You should see "Connected to PostgreSQL at <time>".
 *   Common errors:
 *     - password authentication failed -> wrong DB_PASSWORD in .env
 *     - database "secure_chat" does not exist -> check STEP 1 / DB_NAME
 *     - ECONNREFUSED -> PostgreSQL service is not running, or wrong port
 */

async function testConnection() {
  try {
    const result = await pool.query("SELECT NOW()");
    console.log("Connected to PostgreSQL at", result.rows[0].now);
  } catch (err) {
    console.error("Database connection failed:", err.message);
  }
}

/*
 * ------------------------------------------------------------
 * STEP 7: Export a helper so routes can run queries
 * ------------------------------------------------------------
 */

module.exports = {
  query: (text, params) => pool.query(text, params),
  testConnection,
  end: () => pool.end() // closes all connections (used by the tests)
};

/*
 * ------------------------------------------------------------
 * STEP 8: Use the database inside a route
 * ------------------------------------------------------------
 *   In a route file (for example routes/messages.js):
 *
 *       const db = require("../db/db");
 *
 *       router.get("/", async (req, res) => {
 *         try {
 *           const result = await db.query("SELECT * FROM <your_table>");
 *           res.status(200).json(result.rows);
 *         } catch (err) {
 *           console.error(err);
 *           res.status(500).json({ error: "database error" });
 *         }
 *       });
 *
 *   Notes:
 *     - Route handlers that use the database must be "async" and use "await".
 *     - Always wrap queries in try/catch and answer 500 if something fails.
 *     - Never send err.message to the client: it can leak table names and
 *       other internal details. Log it on the server instead.
 *
 * ------------------------------------------------------------
 * STEP 9: ALWAYS use parameterized queries ($1, $2, ...)
 * ------------------------------------------------------------
 *   WRONG (vulnerable to SQL injection):
 *
 *       db.query("SELECT * FROM users WHERE username = '" + username + "'");
 *
 *     If someone types   ' OR '1'='1   as the username, the query returns
 *     EVERY user.
 *
 *   RIGHT (safe):
 *
 *       db.query("SELECT * FROM users WHERE username = $1", [username]);
 *
 *     pg sends the value separately from the SQL text, so it is treated as
 *     data and can never change the meaning of the query.
 *
 * ------------------------------------------------------------
 * STEP 10: Replace the dummy data
 * ------------------------------------------------------------
 *   When every route reads/writes through db.query(...), remove the
 *   require("../data/dummyData") lines and delete data/dummyData.js.
 */
