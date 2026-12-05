/*
 * tests/helpers.js
 * Shared helpers for the endpoint tests (this file has no tests itself).
 *
 * The tests start the REAL app from backend/server.js on a free port and send
 * real HTTP requests, so sessions, RBAC and encryption are all tested together.
 * They use the real database from your .env, so PostgreSQL must be running and
 * schema.sql must have been run. Every test user has a random name
 * and is deleted at the end (their sessions and messages are deleted with
 * them, because of ON DELETE CASCADE).
 */

require("dotenv").config();
const bcrypt = require("bcryptjs");
const app = require("../backend/server");
const db = require("../backend/db/db");
const userModel = require("../backend/models/userModel");

const PASSWORD = "Str0ng!Pass";

// Start the app on a free port. Returns { server, baseUrl }.
async function startServer() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  return { server, baseUrl: `http://localhost:${server.address().port}` };
}

async function stopServer(server) {
  if (server.closeAllConnections) server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

// A tiny HTTP client that remembers the "sid" cookie, like a browser does.
class Client {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookie = null;
    this.lastSetCookie = null;
  }

  async request(method, path, body) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.cookie) headers.Cookie = this.cookie;

    const response = await fetch(this.baseUrl + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });

    const setCookie = response.headers.getSetCookie();
    if (setCookie.length > 0) {
      this.lastSetCookie = setCookie[0];
      this.cookie = setCookie[0].split(";")[0]; // "sid=..."
    }
    return { status: response.status, data: await response.json() };
  }

  get(path) { return this.request("GET", path); }
  post(path, body) { return this.request("POST", path, body || {}); }
  patch(path, body) { return this.request("PATCH", path, body); }
  delete(path) { return this.request("DELETE", path); }
}

// Create a user directly in the database (a cheap bcrypt cost keeps tests fast).
async function createTestUser(role = "user") {
  const username = "t_" + Math.random().toString(36).slice(2, 10);
  const user = await userModel.createUser(username, await bcrypt.hash(PASSWORD, 4));
  if (role !== "user") await userModel.updateUserRole(user.id, role);
  return { id: user.id, username, password: PASSWORD, role };
}

// A new client that is already logged in as `user`.
async function loginAs(baseUrl, user) {
  const client = new Client(baseUrl);
  const { status } = await client.post("/api/auth/login", {
    username: user.username,
    password: user.password
  });
  if (status !== 200) throw new Error("test login failed for " + user.username);
  return client;
}

async function deleteTestUsers(users) {
  const names = users.map((u) => u.username);
  await db.query("DELETE FROM users WHERE username = ANY($1::varchar[])", [names]);
}

module.exports = {
  PASSWORD, startServer, stopServer, Client, createTestUser, loginAs, deleteTestUsers, db
};
