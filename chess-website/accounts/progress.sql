-- Run once, before deploying achievements, XP and leaderboards (after games3.sql). Safe to run again.
-- wrangler d1 execute chess-accounts --remote --file=progress.sql
CREATE TABLE IF NOT EXISTS progress (
  user_id INTEGER PRIMARY KEY,
  online_xp INTEGER NOT NULL DEFAULT 0,   -- worked out from the games table, never goes down
  ach_xp INTEGER NOT NULL DEFAULT 0,      -- from achievements
  solo_xp INTEGER NOT NULL DEFAULT 0,     -- puzzles, timed runs and computer games, capped per day
  solo_day INTEGER NOT NULL DEFAULT 0,    -- the day solo_today belongs to
  solo_today INTEGER NOT NULL DEFAULT 0,
  board INTEGER NOT NULL DEFAULT 0        -- 1 = shown on the leaderboards for everyone (friends always see each other)
);
CREATE TABLE IF NOT EXISTS achievements (
  user_id INTEGER NOT NULL,
  id TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);
-- the timed run a player has open right now (one at a time)
CREATE TABLE IF NOT EXISTS run_open (
  user_id INTEGER PRIMARY KEY,
  id TEXT NOT NULL,
  kind TEXT NOT NULL,
  mins INTEGER NOT NULL,                  -- 0 = no time limit
  strikes INTEGER NOT NULL,
  started INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS run_best (
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  mins INTEGER NOT NULL,
  strikes INTEGER NOT NULL,
  score INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, mins, strikes)
);
CREATE INDEX IF NOT EXISTS run_best_board ON run_best(kind, mins, strikes, score);
