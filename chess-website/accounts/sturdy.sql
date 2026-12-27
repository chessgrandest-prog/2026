-- Move counts for abandoned games, and the list of things that broke in players' browsers.
-- Only adds tables, so running it again does no harm.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/sturdy.sql
CREATE TABLE IF NOT EXISTS game_seen (
  gid TEXT NOT NULL,                  -- the same id as in the games table
  user_id INTEGER NOT NULL,
  plies INTEGER NOT NULL,             -- how many moves this player's own page saw. Not written any more after the first ten
  PRIMARY KEY (gid, user_id)
);
CREATE TABLE IF NOT EXISTS problems (
  id TEXT PRIMARY KEY,                -- the same mistake in the same place always gets the same id
  msg TEXT NOT NULL,
  place TEXT NOT NULL,                -- file and line
  stack TEXT NOT NULL,
  page TEXT NOT NULL,                 -- the part of the site it happened on
  browser TEXT NOT NULL,
  n INTEGER NOT NULL,                 -- how often
  first INTEGER NOT NULL,
  last INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS problem_days (
  day INTEGER PRIMARY KEY,            -- days since 1970
  n INTEGER NOT NULL                  -- reports that day, so that a flood of them stops at a limit
);
