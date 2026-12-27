-- Take-your-time games: a day or more per move. Only adds a table, so running it again does no harm.
-- Live database:  npx wrangler d1 execute chess-accounts --remote --file=accounts/slow.sql
CREATE TABLE IF NOT EXISTS slow_games (
  id TEXT PRIMARY KEY,                -- in the address: #slow=ID. In the games table the finished game is 'slow' + this
  from_id INTEGER NOT NULL,           -- who asked for the game
  to_id INTEGER NOT NULL,
  side TEXT NOT NULL,                 -- what the first one asked for: 'w', 'b' or 'r' (random)
  white_id INTEGER, black_id INTEGER, -- known once the game begins
  days INTEGER NOT NULL,              -- per move
  game TEXT NOT NULL DEFAULT 'std',   -- 'std', 'odds' or 'army'
  opts TEXT NOT NULL DEFAULT '{}',    -- odds: { give, help: 'from' or 'to' }, army: { points }
  army TEXT,                          -- the army of who asked. Secret until the game begins
  status TEXT NOT NULL,               -- 'asked', 'on', 'done', or 'off' (declined, taken back, or never really begun)
  start TEXT,                         -- the first position
  fen TEXT,                           -- the position now
  moves TEXT NOT NULL DEFAULT '',     -- e2e4 e7e5 ...
  sans TEXT NOT NULL DEFAULT '',      -- e4 e5 ...
  ply INTEGER NOT NULL DEFAULT 0,
  turn_id INTEGER,                    -- whose move it is
  deadline INTEGER,                   -- when that player's time runs out. There is no timer: whoever looks at the game first settles it
  draw_by INTEGER,                    -- who offers a draw
  res TEXT, how TEXT,                 -- '1-0' and 'mate', 'time', 'resign', 'agreed', 'stalemate', 'repetition', 'fifty', 'material' or 'gone'
  created INTEGER NOT NULL, moved INTEGER NOT NULL, ended INTEGER
);
CREATE INDEX IF NOT EXISTS slow_games_from ON slow_games(from_id, status);
CREATE INDEX IF NOT EXISTS slow_games_to ON slow_games(to_id, status);
