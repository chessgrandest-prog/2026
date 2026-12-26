// Tests for looking up Blunderland players: who may be seen, and what is sent.
// Run from the chess-website folder:  node --test accounts/lookup.test.mjs
// Everything runs against a throwaway database in memory.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './accounts.js';
import { movesOnly } from './lookup.js';

const FILES = ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql', 'progress.sql', 'admin.sql', 'recovery.sql'];
function memoryD1(files) {
  const lite = new DatabaseSync(':memory:');
  for (const f of files) lite.exec(readFileSync(new URL('./' + f, import.meta.url), 'utf8'));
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
let env, ann, bob, cat, gid;
async function call(method, path, data, cookie) {
  const res = await handleApi(new Request('https://test.local' + path, {
    method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: data ? JSON.stringify(data) : undefined }), env);
  const text = await res.text(); let body = null; try { body = JSON.parse(text); } catch (e) {}
  return { status: res.status, cookie: res.headers.get('set-cookie'), body, text, type: res.headers.get('content-type') };
}
async function signUp(username) {
  const cookie = (await call('POST', '/api/register', { username, password: 'test-password' })).cookie.split(';')[0];
  return { username, get: p => call('GET', p, null, cookie), post: (p, d) => call('POST', p, d, cookie) };
}
const PGN = (w, b) => `[Event "Casual game"]\n[White "${w}"]\n[Black "${b}"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0\n`;
async function play(white, black, more = {}) {
  const b = { gid: 'GAME-' + (++gid), kind: 'chess', result: '1-0', tc: { min: 5, inc: 0 }, plies: 40, pgn: PGN(white.username, black.username), ...more };
  await white.post('/api/games/report', { ...b, color: 'w', opp: black.username });
  await black.post('/api/games/report', { ...b, color: 'b', opp: white.username });
  return b.gid;
}
async function start(files) { gid = 0; env = { DB: memoryD1(files) }; ann = await signUp('Ann_1'); bob = await signUp('Bobby'); cat = await signUp('Cathy'); }
beforeEach(() => start([...FILES, 'lookup.sql']));

test('everyone can be looked up by default, and turning it off works at once', async () => {
  await play(ann, bob);
  assert.deepEqual((await ann.get('/api/lookup')).body, { on: true, told: false, ready: true, stats: true });
  const seen = await cat.get('/api/lookup/ANN_1');
  assert.equal(seen.status, 200); assert.equal(seen.body.name, 'Ann_1'); assert.equal(seen.body.games.length, 1);
  assert.equal((await ann.post('/api/lookup', { on: false })).body.on, false);
  assert.deepEqual((await ann.get('/api/lookup')).body, { on: false, told: true, ready: true, stats: true });
  const off = await cat.get('/api/lookup/ann_1'), none = await cat.get('/api/lookup/no_such_one');
  assert.equal(off.status, 404); assert.equal(off.text, none.text);   // turned off looks the same as no player
  assert.equal((await cat.get('/api/lookup/ann_1/photo')).status, 404);
  assert.equal((await ann.get('/api/lookup/ann_1')).status, 200);     // her own games stay open to her
  await ann.post('/api/lookup', { on: true });
  assert.equal((await cat.get('/api/lookup/ann_1')).status, 200); assert.equal((await ann.get('/api/lookup')).body.told, true);
});

test('only the exact username works, and nothing lists or suggests players', async () => {
  for (const n of ['ann', 'ann_', 'nn_1', 'ann%25', 'ann_1%20x', '%']) assert.equal((await cat.get('/api/lookup/' + n)).status, 404, n);
  assert.ok(!/ann/i.test((await cat.get('/api/lookup?q=ann_1')).text));
});

test('a stranger never learns the names of opponents, but friends and the opponent do', async () => {
  await play(ann, bob);
  const r = await cat.get('/api/lookup/ann_1');
  assert.equal(r.body.games[0].opp, 'Another player'); assert.ok(!/bobby/i.test(r.text));
  assert.equal((await bob.get('/api/lookup/ann_1')).body.games[0].opp, 'Bobby');    // his own name
  assert.equal((await ann.get('/api/lookup/ann_1')).body.games[0].opp, 'Bobby');    // her own games
  await bob.post('/api/friends/request', { username: 'Cathy' }); await cat.post('/api/friends/respond', { username: 'Bobby', accept: true });
  assert.equal((await cat.get('/api/lookup/ann_1')).body.games[0].opp, 'Bobby');
  await bob.post('/api/lookup', { on: false });
  assert.equal((await cat.get('/api/lookup/ann_1')).body.games[0].opp, 'Another player');
});

test('no email address or sign-in detail is ever sent', async () => {
  env.DB.lite.exec("UPDATE users SET google_sub = 'GOOGLE-SECRET' WHERE username = 'ann_1'");
  await play(ann, bob, { pgn: '[Site "ann@example.com"]\n\n1. e4 {ann@example.com} e5 ann@example.com' });
  const r = await cat.get('/api/lookup/ann_1');
  assert.ok(!/@|GOOGLE|hash|salt|google/i.test(r.text));
  assert.deepEqual(Object.keys(r.body).sort(), ['games', 'joined', 'name', 'next', 'photo', 'ratings', 'self']);
  assert.equal(r.body.games[0].moves, '1. e4 e5');
});

test('blocked either way means not found', async () => {
  await ann.post('/api/block', { username: 'Cathy' });
  assert.equal((await cat.get('/api/lookup/ann_1')).status, 404);
  await cat.post('/api/block', { username: 'Bobby' });
  assert.equal((await cat.get('/api/lookup/bobby')).status, 404);
});

test('you need to be signed in', async () => {
  assert.equal((await call('GET', '/api/lookup/ann_1')).status, 401); assert.equal((await call('GET', '/api/lookup')).status, 401);
});

test('variants, haunted, unfinished and odd games are left out', async () => {
  await play(ann, bob, { variant: 'atomic' }); const h = await play(ann, bob);
  await play(ann, bob, { pgn: '[SetUp "1"]\n[FEN "8/8/8/8/8/8/8/K1k5 w - - 0 1"]\n\n1. Ka2 Kc2' });
  await ann.post('/api/games/report', { gid: 'HALF-1', kind: 'chess', color: 'w', opp: 'Bobby', result: '1-0', tc: { min: 5, inc: 0 }, plies: 40, pgn: PGN('a', 'b') });
  const cols = env.DB.lite.prepare('PRAGMA table_info(haunts)').all().filter(c => c.notnull || c.name === 'gid');
  env.DB.lite.prepare(`INSERT INTO haunts (${cols.map(c => c.name)}) VALUES (${cols.map(() => '?')})`).run(...cols.map(c => c.name === 'gid' ? h : /INT/i.test(c.type) ? 1 : 'x'));
  const good = await play(bob, ann, { result: '0-1' });
  const g = (await ann.get('/api/lookup/ann_1')).body.games;
  assert.equal(g.length, 1, good); assert.equal(g[0].color, 'b'); assert.equal(g[0].res, 'w'); assert.ok(g[0].mine > 1000);
});

test('long histories come in pages without gaps or repeats', async () => {
  const [a, b] = ['ann_1', 'bobby'].map(n => env.DB.lite.prepare('SELECT id FROM users WHERE username = ?').get(n).id);
  const add = env.DB.lite.prepare("INSERT INTO games (gid, kind, cls, white_id, black_id, w_res, b_res, pgn, created, status) VALUES (?, 'chess', 'blitz', ?, ?, '1-0', '1-0', '1. e4 e5', ?, 'final')");
  for (let i = 0; i < 230; i++) add.run('OLD-' + i, a, b, 1000 + i);
  const seen = []; let before = '';
  for (let i = 0; i < 5; i++) { const r = (await ann.get('/api/lookup/ann_1' + before)).body; seen.push(...r.games.map(g => g.t)); if (!r.next) break; before = '?before=' + r.next; }
  assert.equal(seen.length, 230); assert.equal(new Set(seen).size, 230);
});

test('deleting an account removes the setting too', async () => {
  await ann.post('/api/lookup', { on: false }); await ann.post('/api/delete-account', {});
  assert.equal(env.DB.lite.prepare('SELECT COUNT(*) AS c FROM lookup_choice').get().c, 0);
});

test('before lookup.sql has been run, the lookup says so and the rest works', async () => {
  await start(FILES);
  const r = await ann.get('/api/lookup'); assert.equal(r.status, 503); assert.equal(r.body.ready, false); assert.equal((await cat.get('/api/lookup/ann_1')).status, 503);
  assert.equal((await ann.get('/api/games')).status, 200); assert.equal((await ann.post('/api/delete-account', {})).status, 200);
});

test('only moves and clock times survive', () => {
  assert.equal(movesOnly('1. e4 {[%clk 0:05:00] hello} e5 {<b>x</b>} 2. O-O+ e8=Q# 1-0'), '1. e4 {[%clk 0:05:00]} e5 2. O-O+ e8=Q#');
  assert.equal(movesOnly('<script>alert(1)</script>'), '');
});

test('move times and a known ending are passed on, and nothing else from the headers', async () => {
  const pgn = end => `[White "Ann_1"]\n[Black "Bobby"]\n[Termination "${end}"]\n\n1. e4 {[%clk 0:04:58.5]} e5 {[%clk 0:04:57.0]} 1-0\n`;
  await play(ann, bob, { pgn: pgn('time') }); await play(ann, bob, { pgn: pgn('Bobby cried') }); await play(ann, bob);
  const list = (await ann.get('/api/lookup/ann_1')).body.games, by = e => list.filter(g => g.end === e).length;
  assert.equal(by('time'), 1); assert.equal(by(null), 2);
  assert.equal(list.find(g => g.end === 'time').moves, '1. e4 {[%clk 0:04:58.5]} e5 {[%clk 0:04:57.0]}');
});

test('friends see the full stats on a profile until the player hides them or is hidden from lookup', async () => {
  await ann.post('/api/friends/request', { username: 'Bobby' }); await bob.post('/api/friends/request', { username: 'Ann_1' });
  const seen = async () => (await bob.get('/api/profile/ann_1?full=1')).body.stats;
  assert.equal(await seen(), true);
  assert.equal((await ann.post('/api/lookup', { stats: false })).body.stats, false);
  assert.equal(await seen(), false); assert.equal((await ann.get('/api/lookup')).body.stats, false);
  await ann.post('/api/lookup', { stats: true }); assert.equal(await seen(), true);
  await ann.post('/api/lookup', { on: false }); assert.equal(await seen(), false);       // hidden from lookup
  assert.equal((await ann.get('/api/lookup')).body.stats, true);                          // the choice itself is kept
  assert.equal((await cat.get('/api/profile/ann_1?full=1')).status, 404);                 // not a friend
});
