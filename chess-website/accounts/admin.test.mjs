// Tests for the owner account: nobody but a real admin gets anything from /api/admin/.
// Run from the chess-website folder (Node 22.13 or newer, nothing to install):
//   node --test accounts/admin.test.mjs
// Everything runs against a throwaway database in memory. It never touches the live one.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './accounts.js';
import { reservedName } from './admin.js';

const sql = name => readFileSync(new URL('./' + name, import.meta.url), 'utf8');
function memoryD1(files) {
  const lite = new DatabaseSync(':memory:');
  for (const f of files) lite.exec(sql(f));
  const prepare = text => {
    let args = [];
    const st = {
      bind: (...a) => { args = a; return st; },
      first: async () => lite.prepare(text).get(...args) ?? null,
      all: async () => ({ results: lite.prepare(text).all(...args) }),
      run: async () => { const r = lite.prepare(text).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }
    };
    return st;
  };
  return { lite, prepare, batch: async list => { const out = []; for (const s of list) out.push(await s.all()); return out; } };
}

const OLD = ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql'];
let env, sent, online, watching;
const call = async (method, path, data, cookie, headers) => {
  const res = await handleApi(new Request('https://test.local' + path, {
    method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers }, body: data ? JSON.stringify(data) : undefined }), env);
  return { status: res.status, cookie: res.headers.get('set-cookie'), body: await res.json() };
};
async function signUp(username) {
  const r = await call('POST', '/api/register', { username, password: 'test-password' });
  assert.equal(r.status, 200);
  const cookie = r.cookie.split(';')[0];
  return { post: (p, d, h) => call('POST', p, d, cookie, h), get: (p, h) => call('GET', p, null, cookie, h) };
}
const idOf = name => env.DB.lite.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
const count = table => env.DB.lite.prepare('SELECT COUNT(*) AS c FROM ' + table).get().c;
const crown = name => env.DB.lite.prepare('INSERT INTO admins (user_id, created) VALUES (?, 1)').run(idOf(name));   // what make-owner.mjs does

function start(files) {
  sent = []; online = new Map(); watching = {};
  env = { DB: memoryD1(files), HUB: { idFromName: () => 1, get: () => ({ fetch: async (u, o) => {
    if (u.endsWith('/admin/online')) return Response.json({ players: [...online].map(([, name]) => ({ name, status: 'online' })), hidden: 0 });
    if (u.endsWith('/admin/watching')) return Response.json(watching);
    if (u.endsWith('/seen')) return Response.json([]);
    const b = JSON.parse(o.body);
    if (u.endsWith('/admin/send')) { sent.push(b); return Response.json({ sent: b.to == null ? online.size : b.to.filter(x => online.has(x)).length }); }
    return new Response('ok');
  } }) } };
}
beforeEach(() => start([...OLD, 'progress.sql', 'admin.sql', 'recovery.sql', 'lookup.sql', 'logins.sql', 'tournaments.sql', 'sturdy.sql', 'weekly.sql', 'puzzle-tournaments.sql', 'slow.sql', 'fps.sql', 'ranked.sql', 'seasons.sql']));

const ACTIONS = [['GET', 'overview'], ['GET', 'player?name=bob'], ['POST', 'announce', { text: 'hi' }], ['POST', 'haunt', { do: 'add', p: 'Q', sq: 28, where: 'game' }],
  ['POST', 'haunt', { do: 'fx', fx: 'ducks', where: 'watch' }], ['POST', 'test-player', {}], ['POST', 'test-players/delete', {}]];

test('signed-out visitors and normal players get nothing from any admin address', async () => {
  const bob = await signUp('bob');
  for (const [m, p, d] of ACTIONS) {
    assert.equal((await call(m, '/api/admin/' + p, d)).status, 401, p);
    const claims = { ...d, admin: true, user_id: 1 }, headers = { 'x-uid': '1', 'x-name': 'owner', 'x-admin': '1' };
    const r = m === 'GET' ? await bob.get('/api/admin/' + p, headers) : await bob.post('/api/admin/' + p, claims, headers);
    assert.equal(r.status, 404, p);
  }
  assert.equal(sent.length, 0);
  assert.equal(count('admin_log') + count('test_players'), 0);
  assert.equal('admin' in (await bob.get('/api/me')).body, false);
});

test('nobody can sign up with the owner names or look-alikes', async () => {
  for (const n of ['owner', 'Admin', 'ADMIN', '0wner', 'Adm1n', 'the_owner', 'own_er', 'admin2', '_admin_', 'Moderator', 'Blunderland'])
    assert.equal((await call('POST', '/api/register', { username: n, password: 'test-password' })).status, 409, n);
  assert.equal(count('users'), 0);
  for (const n of ['bob', 'landowner', 'modest', 'administer', 'theo', 'player1', 'stafford']) assert.equal(reservedName(n), false, n);
});

test('an account that already had the name has no powers', async () => {
  await signUp('bob');
  env.DB.lite.exec("UPDATE users SET username = 'owner', display = 'Owner'");
  const r = await call('POST', '/api/login', { username: 'owner', password: 'test-password' });
  const cookie = r.cookie.split(';')[0];
  for (const [m, p, d] of ACTIONS) assert.equal((await call(m, '/api/admin/' + p, d, cookie)).status, 404, p);
});

test('the site keeps working, with no admins, before admin.sql has been run', async () => {
  start(OLD);
  const bob = await signUp('bob');
  assert.equal((await bob.get('/api/me')).body.user, 'bob');
  assert.equal((await bob.get('/api/admin/overview')).status, 404);
  assert.equal((await bob.post('/api/delete-account', {})).status, 200);
});

test('an admin can announce, and it is written down', async () => {
  const boss = await signUp('boss'), bob = await signUp('bob');
  crown('boss');
  assert.equal((await boss.get('/api/me')).body.admin, true);
  assert.equal((await boss.post('/api/admin/announce', { text: ' \n ' })).status, 400);
  assert.equal((await boss.post('/api/admin/announce', { text: 'x'.repeat(500) })).status, 200);
  assert.equal(sent.at(-1).msg.text.length, 200);
  const o = (await boss.get('/api/admin/overview')).body;
  assert.equal(o.players, 2); assert.equal(o.log.length, 1);
  assert.ok(o.parts.every(p => p.ok));
  assert.equal((await bob.get('/api/admin/overview')).status, 404);
});

// ----- haunted games -----
const QUEEN = { do: 'add', p: 'Q', sq: 28 };
const seat = (p, opp, color, gid) => p.post('/api/games/beat', { gid, kind: 'chess', color, opp, tc: { min: 5, inc: 0 } });
const report = (p, opp, color, gid) => p.post('/api/games/report', { gid, kind: 'chess', color, result: '1-0', opp, tc: { min: 5, inc: 0 }, plies: 40, pgn: '1. e4 e5' });
async function table() {
  const boss = await signUp('boss'), ann = await signUp('ann'), bob = await signUp('bob');
  crown('boss');
  for (const n of ['boss', 'ann', 'bob']) online.set(idOf(n), n);
  return { boss, ann, bob };
}

test('the admin\'s own game: both players get the change, the sender stays secret, and the game is not rated', async () => {
  const { boss, ann, bob } = await table();
  await seat(boss, 'ann', 'w', 'GAME0001'); await seat(ann, 'boss', 'b', 'GAME0001');
  await seat(ann, 'bob', 'w', 'GAME0002'); await seat(bob, 'ann', 'b', 'GAME0002');
  assert.equal((await boss.post('/api/admin/haunt', { ...QUEEN, where: 'game' })).status, 200);
  const m = sent.at(-1);
  assert.deepEqual([...m.to].sort(), [idOf('boss'), idOf('ann')].sort());
  assert.equal(m.msg.op.gid, 'GAME0001');
  assert.deepEqual(Object.keys(m.msg.op).sort(), ['do', 'gid', 'id', 'p', 'sq']);
  assert.doesNotMatch(JSON.stringify(m.msg), /boss|admin|owner/i);
  const seen = await call('GET', '/api/haunt?id=' + m.msg.op.id);     // what the other browser checks, signed in or not
  assert.deepEqual(seen.body.op, m.msg.op);
  await report(boss, 'ann', 'w', 'GAME0001');
  const done = await report(ann, 'boss', 'b', 'GAME0001');
  assert.equal(done.body.status, 'final'); assert.equal(done.body.rated, false);
  assert.deepEqual((await ann.get('/api/games')).body.ratings, {});
  await report(ann, 'bob', 'w', 'GAME0002');                          // the untouched game still counts
  assert.equal((await report(bob, 'ann', 'b', 'GAME0002')).body.rated, true);
});

test('a watched game: only while watching, and only that game', async () => {
  const { boss, ann, bob } = await table();
  await seat(ann, 'bob', 'w', 'GAME0002'); await seat(bob, 'ann', 'b', 'GAME0002');
  assert.equal((await boss.post('/api/admin/haunt', { ...QUEEN, where: 'watch', uid: idOf('ann'), gid: 'GAME0002' })).status, 409);
  assert.equal(count('haunts'), 0);
  watching = { uid: idOf('ann'), mode: 'net' };
  assert.equal((await boss.post('/api/admin/haunt', { do: 'clock', side: 'b', sec: -60, where: 'watch' })).status, 200);
  assert.deepEqual([...sent.at(-1).to].sort(), [idOf('ann'), idOf('bob')].sort());
  assert.equal((await boss.post('/api/admin/haunt', { do: 'fx', fx: 'ducks', where: 'watch' })).status, 200);
  assert.deepEqual(sent.at(-1).to, [idOf('ann')]); assert.equal(sent.at(-1).by, idOf('boss')); assert.doesNotMatch(JSON.stringify(sent.at(-1).msg), /boss|"by"/);   // for the hub only
  watching = { uid: idOf('ann'), mode: 'cpu' };                       // a game against the computer has no opponent to reach
  assert.equal((await boss.post('/api/admin/haunt', { ...QUEEN, where: 'watch' })).status, 200);
  assert.deepEqual(sent.at(-1).to, [idOf('ann')]); assert.equal(sent.at(-1).msg.op.gid, null);
});

test('changes that make no sense are refused', async () => {
  const { boss } = await table();
  for (const op of [{ do: 'add', p: 'K', sq: 3 }, { do: 'add', p: 'P', sq: 3 }, { do: 'add', p: 'Q', sq: 64 }, { do: 'add', p: 'QQ', sq: 9 }, { do: 'remove' }, { do: 'remove', sq: '5' },
    { do: 'clock', side: 'w', sec: 0 }, { do: 'clock', side: 'x', sec: 5 }, { do: 'clock', side: 'w', sec: 1e9 }, { do: 'fx', fx: 'explode' }, { do: 'win' }, {}])
    assert.equal((await boss.post('/api/admin/haunt', { ...op, where: 'game' })).status, 400, JSON.stringify(op));
  assert.equal((await boss.post('/api/admin/haunt', QUEEN)).status, 400);
  assert.equal(count('haunts'), 0);
});

test('a made-up change is not confirmed', async () => {
  for (const id of ['', 'x', '0'.repeat(32), "' OR 1=1"]) assert.equal((await call('GET', '/api/haunt?id=' + encodeURIComponent(id))).status, 404);
});

test('requests started by another website are refused', async () => {
  const boss = await signUp('boss'); crown('boss');
  assert.equal((await boss.post('/api/admin/announce', { text: 'hi' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await boss.post('/api/admin/announce', { text: 'hi' }, { origin: 'https://test.local' })).status, 200);
});

test('the owner name is public, a secret admin is not, and has the same powers', async () => {
  const { boss, ann, bob } = await table();
  env.DB.lite.prepare('INSERT INTO admins (user_id, created, secret) VALUES (?, 1, 1)').run(idOf('bob'));
  const everyone = await call('GET', '/api/owners');                  // no sign-in needed
  assert.deepEqual(everyone.body, { names: ['boss'] });
  assert.equal((await bob.get('/api/me')).body.admin, true);
  assert.equal((await bob.get('/api/admin/overview')).body.secret, true);
  assert.equal((await boss.get('/api/admin/overview')).body.secret, false);
  await bob.post('/api/admin/announce', { text: 'boo' });
  assert.deepEqual(sent.at(-1).msg, { t: 'say', text: 'boo', from: 'Blunderland' });
  await boss.post('/api/admin/announce', { text: 'boo' });
  assert.equal(sent.at(-1).msg.from, 'boss');
  await seat(bob, 'ann', 'w', 'GAME0003'); await seat(ann, 'bob', 'b', 'GAME0003');
  assert.equal((await bob.post('/api/admin/haunt', { ...QUEEN, where: 'game' })).status, 200);
  assert.doesNotMatch(JSON.stringify(sent.at(-1).msg), /bob|secret|admin|owner/i);
  await ann.post('/api/friends/request', { username: 'bob' }); await bob.post('/api/friends/respond', { username: 'ann', accept: true });
  for (const p of ['/api/profile/bob?full=1', '/api/profile?name=bob&full=1', '/api/friends', '/api/games', '/api/leaderboard?type=xp&scope=friends'])
    assert.doesNotMatch(JSON.stringify((await ann.get(p)).body), /secret|admin/i, p);
});

test('before admin.sql has been run nobody glows', async () => {
  start(OLD);
  assert.deepEqual((await call('GET', '/api/owners')).body, { names: [] });
});

test('losing the admin row takes the powers away at once, on the same sign-in', async () => {
  const boss = await signUp('boss'); crown('boss');
  assert.equal((await boss.get('/api/admin/overview')).status, 200);
  env.DB.lite.exec('DELETE FROM admins');
  assert.equal((await boss.get('/api/admin/overview')).status, 404);
});

test('deleting an admin account removes its powers too', async () => {
  const boss = await signUp('boss'); crown('boss');
  assert.equal((await boss.post('/api/delete-account', {})).status, 200);
  assert.equal(count('admins'), 0);
});

test('test players can sign in, and deleting them leaves everyone else alone', async () => {
  const boss = await signUp('boss'); await signUp('bob'); crown('boss');
  const t = (await boss.post('/api/admin/test-player', {})).body;
  assert.equal((await call('POST', '/api/login', { username: t.username, password: t.password })).status, 200);
  for (let i = 0; i < 9; i++) assert.equal((await boss.post('/api/admin/test-player', {})).status, 200);
  assert.equal((await boss.post('/api/admin/test-player', {})).status, 400);
  assert.equal(count('users'), 12);
  assert.equal((await boss.post('/api/admin/test-players/delete', {})).body.deleted, 10);
  assert.equal(count('users'), 2); assert.equal(count('test_players'), 0); assert.equal(count('admins'), 1);
  assert.equal((await call('POST', '/api/login', { username: t.username, password: t.password })).status, 401);
});
