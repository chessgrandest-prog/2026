-- Ranked seasons, rank badges and the three jobs a day in Blunderground. Only adds tables, so running it again does no harm.
-- Needs ranked.sql (and with it fps.sql) first. The first season is the month in which somebody first opens ranked after this.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/seasons.sql
CREATE TABLE IF NOT EXISTS fps_seasons (   -- the seasons that were opened. The primary key makes sure that the ladder is only cleared once
  id INTEGER PRIMARY KEY,                  -- year * 12 + month (0 to 11)
  start INTEGER NOT NULL,                  -- opponents from before this don't count in it. 0 for the very first
  at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS fps_season (    -- how everybody ended a finished season
  season INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  rating INTEGER NOT NULL,
  peak INTEGER NOT NULL,
  n INTEGER NOT NULL,
  w INTEGER NOT NULL,
  foes INTEGER NOT NULL,
  place INTEGER,                           -- NULL: not on the ladder
  PRIMARY KEY (season, user_id)
);
CREATE INDEX IF NOT EXISTS fps_season_who ON fps_season(user_id);
CREATE TABLE IF NOT EXISTS fps_badges (    -- the code with which others can look up a rank, see accounts/seasons.js
  user_id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS fps_jobs (      -- jobs that were done. Kept for a few days
  user_id INTEGER NOT NULL,
  day INTEGER NOT NULL,
  job TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day, job)
);
CREATE INDEX IF NOT EXISTS fps_jobs_day ON fps_jobs(day);
