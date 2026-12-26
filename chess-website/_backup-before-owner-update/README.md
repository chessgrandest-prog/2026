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

## Start again with an empty database

Stop the site, delete the `.wrangler/state` folder, and repeat step 1. That folder holds only local data. Do not commit `.wrangler` to git.

## Deploying

`npx wrangler deploy` publishes to the live site, which uses the live database. The local setting does not change that.
