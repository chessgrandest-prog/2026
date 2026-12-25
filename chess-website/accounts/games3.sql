-- Run once, before deploying 4-player ratings (after games2.sql).
-- wrangler d1 execute chess-accounts --remote --file=games3.sql
-- Each signed-in player of an online 4-player game has one row per game. Bots and guests without an account have none.
CREATE TABLE IF NOT EXISTS fp_seats (
  gid TEXT NOT NULL,                  -- shared by everyone in the game (the host makes it)
  seat INTEGER NOT NULL,              -- 0 Red (the host), 1 Blue, 2 Yellow, 3 Green
  user_id INTEGER NOT NULL,           -- 0 = deleted account
  beat INTEGER NOT NULL,              -- last time this player's page checked in
  places TEXT,                        -- the final standings this player reported, e.g. '1,3,2,4' (one place per seat)
  plies INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'live',  -- 'live', 'final' or 'disputed'
  rated INTEGER NOT NULL DEFAULT 0,
  place INTEGER,                      -- this player's agreed place
  r_before INTEGER, r_after INTEGER,
  PRIMARY KEY (gid, seat)
);
CREATE UNIQUE INDEX IF NOT EXISTS fp_seats_once ON fp_seats(gid, user_id) WHERE user_id > 0;
CREATE INDEX IF NOT EXISTS fp_seats_user ON fp_seats(user_id, created);
