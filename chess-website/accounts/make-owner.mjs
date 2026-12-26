// Makes the site's owner account, or gives it a new password. Run it from the chess-website folder (the one with wrangler.jsonc):
//   node accounts/make-owner.mjs           the test database on this computer
//   node accounts/make-owner.mjs --live    the real site
// Two more jobs, also with --live for the real site:
//   --secret    gives an everyday account the same powers. Other players see no sign of it, and its password stays the same
//   --remove    takes the powers away from an account. The account itself stays
// You type the password here. It is hashed on this computer, and only the hash is sent to the database.
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';

const NAMES = ['owner', 'admin'], ITERS = 100000;   // ITERS must match accounts.js
const live = process.argv.includes('--live'), at = process.argv.indexOf('--persist-to');
const secret = process.argv.includes('--secret'), remove = process.argv.includes('--remove');
const where = live ? ['--remote'] : ['--local', ...(at > 0 ? ['--persist-to', process.argv[at + 1]] : [])];
const quit = text => { console.error('\n' + text); process.exit(1); };
if (!process.stdin.isTTY) quit('Run this in a normal terminal window, so you can type the password.');

function wrangler(...args) {
  const all = ['wrangler', 'd1', 'execute', 'chess-accounts', ...where, '--yes', '--json', ...args], win = process.platform === 'win32';
  // Windows can only start npx through its shell. Nothing here contains a double quote or a percent sign.
  const r = win ? spawnSync('npx ' + all.map(a => '"' + a + '"').join(' '), { shell: true, encoding: 'utf8' }) : spawnSync('npx', all, { encoding: 'utf8' });
  if (r.status !== 0) quit('The database command failed:\n' + (r.stdout || '') + (r.stderr || r.error || ''));
  return r.stdout;
}
const query = sql => { const out = wrangler('--command', sql); return JSON.parse(out.slice(out.indexOf('[')))[0].results; };

function ask(text, hidden) {
  return new Promise(done => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.on('SIGINT', () => quit('Stopped. Nothing was changed.'));
    rl.question(text, a => { rl.close(); if (hidden) process.stdout.write('\n'); done(a); });
    if (hidden) rl._writeToOutput = () => {};   // show nothing while the password is typed
  });
}
const b64 = buf => Buffer.from(buf).toString('base64');

console.log(live ? '\nThis changes the REAL site\'s database.' : '\nThis changes the test database on this computer. Add --live for the real site.');

if (secret || remove) {
  const n = (await ask(remove ? 'Username to take the powers away from: ' : 'Username of your everyday account: ')).trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(n)) quit('That is not a username. Nothing was changed.');
  console.log('Checking the database...');
  wrangler('--file', 'accounts/admin.sql');
  const look = () => query(`SELECT u.id, u.display, u.created, a.user_id AS admin, a.secret FROM users u LEFT JOIN admins a ON a.user_id = u.id WHERE u.username = '${n}'`)[0];
  const u = look();
  if (!u) quit(`There is no account called ${n}. Nothing was changed.`);
  if (remove && !u.admin) quit(`${u.display} has no owner powers. Nothing was changed.`);
  if (secret && u.admin) quit(u.secret ? `${u.display} has the powers already. Nothing was changed.` : `${u.display} is the owner account with the glowing name. Nothing was changed.`);
  console.log(`\nFound ${u.display}, made on ${new Date(u.created).toLocaleString()}.`);
  if (secret) console.log('Whoever can sign in to this account gets every owner power, so go on only if it is yours and has a strong password.');
  if ((await ask(`Type YES to ${remove ? 'take the powers away from' : 'give the powers to'} ${u.display}: `)).trim() !== 'YES') quit('Stopped. Nothing was changed.');
  query(remove ? `DELETE FROM admins WHERE user_id = ${u.id}` : `INSERT INTO admins (user_id, created, secret) VALUES (${u.id}, ${Date.now()}, 1)`);
  if (!!look().admin === remove) quit('That did not work. Try again.');
  console.log(remove ? `\nDone. ${u.display} is a normal account again.` : `\nDone. ${u.display} has the powers, and looks like any other player. Reload the site while signed in to it, then press the crown. Only you see the crown.`);
  process.exit(0);
}

const name = (await ask('Name for the account, Owner or Admin: ')).trim(), user = name.toLowerCase();
if (!NAMES.includes(user)) quit('The name has to be Owner or Admin. Nothing was changed.');

console.log('Checking the database...');
wrangler('--file', 'accounts/admin.sql');
const old = query(`SELECT u.id, u.display, u.created, a.user_id AS admin FROM users u LEFT JOIN admins a ON a.user_id = u.id WHERE u.username = '${user}'`)[0];
if (old && !old.admin) {
  console.log(`\nSomebody already has an account called ${old.display}, made on ${new Date(old.created).toLocaleString()}.`);
  console.log('If that is not you, stop here and run this again with the other name. Going on would take the account away from them.');
  if ((await ask('Type MINE if it is your own account: ')).trim() !== 'MINE') quit('Stopped. That account was not changed.');
} else if (old) console.log(`\n${old.display} is already the owner account. This gives it a new password.`);

const pw = await ask('Password, at least 10 characters (nothing shows while you type): ', true);
if (pw.length < 10 || pw.length > 200) quit('The password must be 10 to 200 characters. Nothing was changed.');
if (await ask('Same password again: ', true) !== pw) quit('The two passwords were different. Nothing was changed.');

const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
const hash = b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERS }, key, 256)), s = b64(salt), now = Date.now();
// the salt is new and random, so the last step can only ever match the account that was just written
query((old
  ? `UPDATE users SET salt = '${s}', hash = '${hash}', iters = ${ITERS}, google_sub = NULL WHERE id = ${old.id} AND username = '${user}'; DELETE FROM sessions WHERE user_id = ${old.id};`
  : `INSERT INTO users (username, display, salt, hash, iters, created) VALUES ('${user}', '${name}', '${s}', '${hash}', ${ITERS}, ${now});`)
  + ` INSERT INTO admins (user_id, created) SELECT id, ${now} FROM users WHERE username = '${user}' AND salt = '${s}' ON CONFLICT(user_id) DO UPDATE SET secret = 0; DELETE FROM fails WHERE username = '${user}';`);
const ok = query(`SELECT 1 AS x FROM admins a JOIN users u ON u.id = a.user_id WHERE u.username = '${user}' AND u.salt = '${s}'`)[0];
if (!ok) quit('That did not work, and the account is not an admin. Try again.');
console.log(`\nDone. Sign in on the site as ${old ? old.display : name} with that password, then press the crown.` + (old ? ' Every device that was signed in to it has been signed out.' : ''));
