-- Recovery codes, for people who forget their password. Only adds a table, so running it again does no harm.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/recovery.sql
CREATE TABLE IF NOT EXISTS recovery (
  user_id INTEGER PRIMARY KEY,
  hash TEXT NOT NULL,                 -- of the code, never the code itself
  created INTEGER NOT NULL
);
