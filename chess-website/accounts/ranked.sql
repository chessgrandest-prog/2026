-- Ranked Blunderground duels: the ratings and every match. Only adds tables, so running it again does no harm.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/ranked.sql
CREATE TABLE IF NOT EXISTS fps_rank (    -- one row per player who has finished a ranked match
  user_id INTEGER PRIMARY KEY,
  rating INTEGER NOT NULL,
  peak INTEGER NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,          -- rated matches
  w INTEGER NOT NULL DEFAULT 0,          -- won
  foes INTEGER NOT NULL DEFAULT 0,       -- different opponents
  streak INTEGER NOT NULL DEFAULT 0,     -- wins in a row, or losses when below zero
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS fps_rank_board ON fps_rank(rating);
CREATE TABLE IF NOT EXISTS fps_ranked (  -- finished matches. A deleted account becomes 0
  mid TEXT PRIMARY KEY,
  a_id INTEGER NOT NULL,
  b_id INTEGER NOT NULL,
  aw INTEGER NOT NULL,                   -- duels won
  bw INTEGER NOT NULL,
  won INTEGER,                           -- 0: a, 1: b, NULL: it counts for nobody
  why TEXT NOT NULL,                     -- score, left, away, clash, link, idle, odd
  rated INTEGER NOT NULL,
  a_was INTEGER, a_now INTEGER,
  b_was INTEGER, b_now INTEGER,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS fps_ranked_a ON fps_ranked(a_id, at);
CREATE INDEX IF NOT EXISTS fps_ranked_b ON fps_ranked(b_id, at);
