-- Run once, before deploying the game history and ratings update.
-- wrangler d1 execute chess-accounts --remote --file=games.sql
CREATE TABLE IF NOT EXISTS games (
  gid TEXT PRIMARY KEY,               -- shared by both players (the host makes it)
  kind TEXT NOT NULL,                 -- 'chess' or 'battle'
  cls TEXT NOT NULL,                  -- bullet, blitz, rapid, classical, untimed, battle
  white_id INTEGER NOT NULL,          -- for battles: the host is white, the guest is black. 0 = deleted account
  black_id INTEGER NOT NULL,
  w_res TEXT,                         -- the result each player reported: '1-0', '0-1' or '1/2-1/2'
  b_res TEXT,
  pgn TEXT NOT NULL DEFAULT '',
  tc_min INTEGER NOT NULL DEFAULT 0,
  tc_inc INTEGER NOT NULL DEFAULT 0,
  plies INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  status TEXT NOT NULL,               -- 'pending' (one report so far), 'final' (both agree), 'disputed'
  rated INTEGER NOT NULL DEFAULT 0,
  w_before INTEGER, b_before INTEGER,
  w_after INTEGER, b_after INTEGER
);
CREATE INDEX IF NOT EXISTS games_white ON games(white_id, created);
CREATE INDEX IF NOT EXISTS games_black ON games(black_id, created);
CREATE TABLE IF NOT EXISTS ratings (
  user_id INTEGER NOT NULL,
  cls TEXT NOT NULL,
  rating INTEGER NOT NULL,
  n INTEGER NOT NULL,                 -- rated games played in this class
  PRIMARY KEY (user_id, cls)
);
