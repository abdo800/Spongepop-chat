-- reset.sql
-- ------------------------------------------------------------
-- DEVELOPMENT ONLY. Deletes every table of the chat application,
-- including older versions (Stage 2, and the earlier Milestone 3 tables
-- direct_messages, role_permissions, permissions and roles), and all the
-- data inside them.
--
-- Run this ONCE if your secure_chat database still has older tables.
-- Then run schema.sql again:
--     reset.sql  ->  schema.sql
-- Never run it on a database whose data you want to keep.
-- ------------------------------------------------------------
BEGIN;
DROP TABLE IF EXISTS direct_messages  CASCADE;
DROP TABLE IF EXISTS messages         CASCADE;
DROP TABLE IF EXISTS chat_sessions    CASCADE;
DROP TABLE IF EXISTS role_permissions CASCADE;
DROP TABLE IF EXISTS users            CASCADE;
DROP TABLE IF EXISTS permissions      CASCADE;
DROP TABLE IF EXISTS roles            CASCADE;
COMMIT;
