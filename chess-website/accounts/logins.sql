-- Changing usernames: old names stay reserved for a while. Only adds a table, so running it again does no harm.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/logins.sql
CREATE TABLE IF NOT EXISTS old_names (
  username TEXT PRIMARY KEY,          -- the name somebody gave up, lowercase
  display TEXT,                       -- the same name as it was written, for "formerly known as" on friends' profiles
  user_id INTEGER NOT NULL,           -- who had it. Until the time is up, only they can take it back
  created INTEGER NOT NULL            -- when they gave it up
);
CREATE INDEX IF NOT EXISTS old_names_user ON old_names(user_id);
