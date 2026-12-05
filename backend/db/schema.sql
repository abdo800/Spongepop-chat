-- schema.sql  (Milestone 3, Task 1)
-- ------------------------------------------------------------
-- Run in pgAdmin 4 (Query Tool on the secure_chat database).
-- Three tables:
--
--   users ---< chat_sessions ---< messages
--     |                             |
--     +-----------------------------+   (a message has a sender, and
--                                        optionally a recipient)
--
-- - The role of a user is a column of users (user, moderator or admin).
--   What each role may do is defined in backend/utils/permissions.js.
-- - messages holds BOTH chats: recipient_id empty = group chat,
--   recipient_id filled = private one-to-one message.
-- - Passwords are bcrypt HASHES. Message text is stored ENCRYPTED
--   (AES-256-GCM). Each chat session has its own one-time key, itself
--   encrypted ("wrapped") with the master key.
-- ------------------------------------------------------------
BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id             SERIAL PRIMARY KEY,
  username       VARCHAR(20) NOT NULL UNIQUE,
  password_hash  TEXT        NOT NULL,                  -- bcrypt hash, never the password
  role           VARCHAR(20) NOT NULL DEFAULT 'user'    -- exactly three privilege levels
                 CHECK (role IN ('user', 'moderator', 'admin')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()     -- date joined
);

-- "Alice" and "alice" must not both exist (the UNIQUE above is case sensitive)
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (LOWER(username));

-- One row per chat session (from the first message after login until logout)
CREATE TABLE IF NOT EXISTS chat_sessions (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wrapped_key  TEXT        NOT NULL,                    -- session key encrypted with MASTER_KEY
  started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at     TIMESTAMPTZ                              -- NULL while the session is open
);

-- Group chat AND one-to-one chat
CREATE TABLE IF NOT EXISTS messages (
  id               SERIAL PRIMARY KEY,
  sender_id        INTEGER     NOT NULL REFERENCES users(id)         ON DELETE CASCADE,
  recipient_id     INTEGER              REFERENCES users(id)         ON DELETE CASCADE,  -- NULL = group chat
  chat_session_id  INTEGER     NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  encrypted_text   TEXT        NOT NULL,                -- "iv:tag:ciphertext" (hex)
  sent_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),  -- date and time of the message
  CONSTRAINT messages_not_to_self CHECK (recipient_id IS NULL OR sender_id <> recipient_id)
);

-- Indexes for the queries the app runs all the time
CREATE INDEX IF NOT EXISTS chat_sessions_user_idx ON chat_sessions (user_id);
CREATE INDEX IF NOT EXISTS messages_pair_idx      ON messages (sender_id, recipient_id, id);

COMMIT;
