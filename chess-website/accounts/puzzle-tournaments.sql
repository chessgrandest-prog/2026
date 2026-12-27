-- Puzzle races, a kind of tournament. Only adds tables, so running it again does no harm. Needs tournaments.sql first.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/puzzle-tournaments.sql
CREATE TABLE IF NOT EXISTS tour_puzzles (
  tour_id TEXT PRIMARY KEY,
  list TEXT NOT NULL                  -- the puzzles everybody gets, in order. One per line: id|position|moves|rating|themes
);
CREATE TABLE IF NOT EXISTS tour_solves (
  tour_id TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  solved INTEGER NOT NULL DEFAULT 0,
  missed INTEGER NOT NULL DEFAULT 0,
  last_ms INTEGER NOT NULL DEFAULT 0, -- when the latest solve came, counted from the start of the race. Breaks ties
  marks TEXT NOT NULL DEFAULT '',     -- one sign per puzzle: 1 solved, 0 missed
  done INTEGER NOT NULL DEFAULT 0,    -- 1 = stopped early, or solved everything
  PRIMARY KEY (tour_id, user_id)
);
