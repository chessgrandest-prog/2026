-- FPS Chess: numbers, the Survival boards and wins against real people. Only adds tables, so running it again does no harm.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/fps.sql
CREATE TABLE IF NOT EXISTS fps_mode (   -- one row per player and mode: surv, ffa, team, flags, duel (captures), solo (just duel)
  user_id INTEGER NOT NULL,
  mode TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,         -- played
  w INTEGER NOT NULL DEFAULT 0,         -- won
  k INTEGER NOT NULL DEFAULT 0,         -- kills
  d INTEGER NOT NULL DEFAULT 0,         -- deaths
  h INTEGER NOT NULL DEFAULT 0,         -- kills by headshot
  s INTEGER NOT NULL DEFAULT 0,         -- shots fired
  l INTEGER NOT NULL DEFAULT 0,         -- shots that hit something
  f INTEGER NOT NULL DEFAULT 0,         -- flags raised
  t INTEGER NOT NULL DEFAULT 0,         -- seconds played
  b INTEGER NOT NULL DEFAULT 0,         -- best wave, Survival only
  PRIMARY KEY (user_id, mode)
);
CREATE TABLE IF NOT EXISTS fps_piece (  -- the same per piece
  user_id INTEGER NOT NULL,
  piece TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  w INTEGER NOT NULL DEFAULT 0,
  k INTEGER NOT NULL DEFAULT 0,
  d INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, piece)
);
CREATE TABLE IF NOT EXISTS fps_open (   -- the Survival run a player has going (one at a time)
  user_id INTEGER PRIMARY KEY,
  id TEXT NOT NULL,
  piece TEXT NOT NULL,
  started INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS fps_surv (   -- best Survival run per week. Week 0 is the best of all time
  user_id INTEGER NOT NULL,
  week INTEGER NOT NULL,                -- see weekOf() in progress.js
  score INTEGER NOT NULL,
  wave INTEGER NOT NULL,
  kills INTEGER NOT NULL,
  piece TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, week)
);
CREATE INDEX IF NOT EXISTS fps_surv_board ON fps_surv(week, score);
CREATE TABLE IF NOT EXISTS fps_match (  -- who says they won or lost which match with real people. Kept for two days
  mid TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  won INTEGER NOT NULL,
  at INTEGER NOT NULL,
  paid INTEGER NOT NULL DEFAULT 0,      -- when the XP for it was given
  PRIMARY KEY (mid, user_id)
);
CREATE INDEX IF NOT EXISTS fps_match_at ON fps_match(at);
CREATE INDEX IF NOT EXISTS fps_match_user ON fps_match(user_id, paid);
