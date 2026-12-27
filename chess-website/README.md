# Blunderland: running it on your own computer

Local runs use a separate test database on your computer. They do not touch the live player data.

You need Node.js 22.19 or newer. Run every command from this folder, the one with `wrangler.jsonc` in it.

## 1. Create the local database (first time only)

Run these one at a time, in this order:

```
npx wrangler d1 execute chess-accounts --local --file=accounts/schema.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/google.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/games.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/games2.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/games3.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/progress.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/admin.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/recovery.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/lookup.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/logins.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/tournaments.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/sturdy.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/weekly.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/puzzle-tournaments.sql
npx wrangler d1 execute chess-accounts --local --file=accounts/slow.sql
```

Each should say `Resource location: local`. Running `google.sql` or `games2.sql` a second time gives a "duplicate column" error, which means that step is already done.

**Use `--local`, not `--remote`.** The comments inside some of the SQL files show `--remote` commands. Those change the live database.

## 2. Start the site

```
npx wrangler dev --local
```

Before you use the site, check the list of bindings it prints. The `chess_accounts` line must say `local`. If it says `remote`, press Ctrl+C and check that `wrangler.jsonc` has no `"remote": true`.

Then open the address it prints, normally http://localhost:8787. The local database starts empty, so register a new test account.

Google sign-in works locally only if that address is an authorized JavaScript origin for the client ID in Google Cloud. Username and password accounts need no setup.

## The owner account

```
node accounts/make-owner.mjs
```

Run it in a normal terminal, pick the name Owner or Admin, and type a password. Nothing shows while you type. This makes the account in your local database. Add `--live` to do it on the real site. Run it again whenever you want a new password. Then sign in on the site and press the crown.

Nobody can register those names on the site, and the server checks every owner action, so this script is the only way to become the owner.

The Owner name is bold and glows for everyone. To give your everyday account the same powers without any sign that other players could see:

```
node accounts/make-owner.mjs --secret
```

It asks for the username and checks that the account exists. `--remove` takes the powers away from an account again. Add `--live` for the real site.

Tests: `node --test accounts/*.test.mjs`

## Start again with an empty database

Stop the site, delete the `.wrangler/state` folder, and repeat step 1. That folder holds only local data. Do not commit `.wrangler` to git.

## Deploying

`npx wrangler deploy` publishes to the live site, which uses the live database. The local setting does not change that.

New SQL files go to the live database first, with `--remote` instead of `--local`, and then the site is deployed. `games3.sql`, `progress.sql`, `admin.sql`, `recovery.sql`, `lookup.sql`, `logins.sql`, `tournaments.sql`, `sturdy.sql`, `weekly.sql`, `puzzle-tournaments.sql` and `slow.sql` only add tables, so running them again does no harm. The owner panel lists any that are missing.

## Where things are

There is no build step. `public/index.html` holds the page itself and loads everything else in a fixed order.

- `public/js/core/`: what used to be inside `index.html`, one file per subject (`board.js`, `clocks.js`, `online.js`, `puzzles.js`, `train.js`, `account.js` and so on). They share their names with each other, like one long script, and **the order in `index.html` matters**: code that runs while a file loads may only use files above it.
- `public/css/core/`: the styles that used to be inside `index.html`.
- `public/js/lazy.js`: the files that load only when somebody needs them (player lookup, stats, tournaments, the connection for online games, and others). Its first lines explain how to add one.
- `public/js/oops.js` and `accounts/problems.js`: the error catcher. What breaks for players shows up in the owner panel, without names.
- `public/js/full.js`: what players see when Cloudflare's free limit for the day is used up.
- `public/sw.js` and `public/js/offline.js`: working without internet. The network always goes first, so a deploy reaches everybody on their next visit. To switch it off for everybody, follow the note at the top of `sw.js`.

`node --test accounts/site.test.mjs` checks that no file was forgotten.

## Leaving Leela out

No license was found for Leela's network file, so publishing it is the owner's choice. To leave her out:

1. In `public/js/engines.js`, near the top, change `const LEELA_ON = true;` to `const LEELA_ON = false;`. That removes her from the menus.
2. Delete the folder `public/engines/leela`. Without this step the file would still be on the site for anyone with its address.
3. Deploy.

Patricia, Maia and Stockfish do not need that folder. To bring her back, undo both steps.
