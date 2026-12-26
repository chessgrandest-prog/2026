-- The owner account's tables. "node accounts/make-owner.mjs" runs this file for you.
-- Safe to run more than once.
-- Only someone who can write to this database can make an admin: no page or request on the site adds a row here.
CREATE TABLE IF NOT EXISTS admins (
  user_id INTEGER PRIMARY KEY,
  created INTEGER NOT NULL,
  secret INTEGER NOT NULL DEFAULT 0   -- 1 = same powers, but nothing other players receive may show it
);
-- what the owner account did, newest shown in the owner panel
CREATE TABLE IF NOT EXISTS admin_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
-- every change made to a game that was being played. A game listed here is never rated
CREATE TABLE IF NOT EXISTS haunts (
  id TEXT PRIMARY KEY,                -- random, known only to the players of that game
  gid TEXT,                           -- the game in the games table, or NULL for a game that could not be rated anyway
  op TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS haunts_gid ON haunts(gid);
-- accounts made with "Make a test player", so they can be deleted together (and left out of leaderboards)
CREATE TABLE IF NOT EXISTS test_players (
  user_id INTEGER PRIMARY KEY,
  created INTEGER NOT NULL
);
