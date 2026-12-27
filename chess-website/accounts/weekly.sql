-- The weekly XP board and picked titles. Only adds tables, so running it again does no harm.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/weekly.sql
CREATE TABLE IF NOT EXISTS xp_week (
  user_id INTEGER NOT NULL,
  week INTEGER NOT NULL,              -- which week, see weekOf() in progress.js. A week starts on Monday at 06:00 UTC
  online INTEGER NOT NULL DEFAULT 0,  -- from online games, worked out from the games table
  solo INTEGER NOT NULL DEFAULT 0,    -- from puzzles, timed runs and computer games
  PRIMARY KEY (user_id, week)
);
CREATE INDEX IF NOT EXISTS xp_week_board ON xp_week(week);
CREATE TABLE IF NOT EXISTS title_pick (
  user_id INTEGER PRIMARY KEY,        -- no row = the title follows the level
  level INTEGER NOT NULL              -- the level the picked title belongs to
);
