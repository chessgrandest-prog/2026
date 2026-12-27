-- Tournaments made by players. Only adds tables, so running it again does no harm.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/tournaments.sql
CREATE TABLE IF NOT EXISTS tours (
  id TEXT PRIMARY KEY,                -- the code in the invite link
  name TEXT NOT NULL,
  owner INTEGER NOT NULL,             -- who made it
  kind TEXT NOT NULL,                 -- 'round' (everyone plays everyone) or 'arena' (keep playing until time runs out)
  tc_min INTEGER NOT NULL,
  tc_inc INTEGER NOT NULL,
  variant TEXT NOT NULL DEFAULT 'std',
  rated INTEGER NOT NULL DEFAULT 0,
  open INTEGER NOT NULL DEFAULT 0,    -- 1 = on the list for everybody, 0 = only with the link
  mins INTEGER NOT NULL DEFAULT 0,    -- arena: how long it lasts
  twice INTEGER NOT NULL DEFAULT 0,   -- round: everybody meets twice
  status TEXT NOT NULL,               -- 'new', 'on', 'done', or 'off' (called off, or nobody came)
  round INTEGER NOT NULL DEFAULT 0,
  rounds INTEGER NOT NULL DEFAULT 0,
  starts INTEGER,                     -- planned start, or NULL when the creator starts it by hand
  began INTEGER,
  ends INTEGER,
  ended INTEGER,
  created INTEGER NOT NULL,
  busy INTEGER NOT NULL DEFAULT 0     -- one request at a time makes pairings: until when it has the turn
);
CREATE INDEX IF NOT EXISTS tours_status ON tours(status, created);
CREATE INDEX IF NOT EXISTS tours_owner ON tours(owner, status);
CREATE TABLE IF NOT EXISTS tour_players (
  tour_id TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  joined INTEGER NOT NULL,
  seat INTEGER NOT NULL DEFAULT 0,    -- round: the place in the schedule
  gone INTEGER NOT NULL DEFAULT 0,    -- 1 = left, 2 = removed by the creator
  looking INTEGER NOT NULL DEFAULT 0, -- arena: since when they are waiting for an opponent
  seen INTEGER NOT NULL DEFAULT 0,    -- when their page last checked in
  missed INTEGER NOT NULL DEFAULT 0,  -- games in a row they did not show up for
  PRIMARY KEY (tour_id, user_id)
);
CREATE INDEX IF NOT EXISTS tour_players_user ON tour_players(user_id);
CREATE TABLE IF NOT EXISTS tour_games (
  gid TEXT PRIMARY KEY,               -- the same id as in the games table, where both players report the result
  tour_id TEXT NOT NULL,
  round INTEGER NOT NULL DEFAULT 0,
  white_id INTEGER NOT NULL,
  black_id INTEGER NOT NULL,
  w_ready INTEGER NOT NULL DEFAULT 0,
  b_ready INTEGER NOT NULL DEFAULT 0,
  code TEXT,                          -- white has opened the board under this code
  paired INTEGER NOT NULL,
  due INTEGER NOT NULL,               -- whoever is not there by then loses
  pend INTEGER,                       -- since when only one player has reported, or the two disagree
  res TEXT,                           -- '1-0', '0-1', '1/2-1/2', or '0-0' (nobody gets anything)
  how TEXT,                           -- 'played', 'left', 'noshow', 'gone', 'argued', 'link', 'void' or 'set' (by the creator)
  ended INTEGER
);
CREATE INDEX IF NOT EXISTS tour_games_tour ON tour_games(tour_id, paired);
