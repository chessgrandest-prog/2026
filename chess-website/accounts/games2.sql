-- Run once, before deploying the "leave and come back" update (after games.sql).
-- wrangler d1 execute chess-accounts --remote --file=games2.sql
ALTER TABLE games ADD COLUMN w_beat INTEGER;     -- last time each player's open game page checked in
ALTER TABLE games ADD COLUMN b_beat INTEGER;
ALTER TABLE games ADD COLUMN reason TEXT;        -- 'abandoned' when someone left and did not come back
