-- Player lookup: who turned it off, and who has seen the notice about it. Only adds a table, so running it again does no harm.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/lookup.sql
CREATE TABLE IF NOT EXISTS lookup_choice (
  user_id INTEGER PRIMARY KEY,        -- no row = other players may look me up, and I have not seen the notice yet
  hidden INTEGER NOT NULL,            -- 1 = nobody may look me up
  created INTEGER NOT NULL
);
