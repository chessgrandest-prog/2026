// Tests for achievements, XP and leaderboards.
// Run from the chess-website folder (Node 22.13 or newer, nothing to install):
//   node --test accounts/progress.test.mjs
// Everything runs against a throwaway database in memory. It never touches the live one.
import { test, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './accounts.js';
import { rankOf, survMost, SOLO_CAP } from './progress.js';

const BASE = ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql'];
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

let env, ann, bob, cat, gid = 0;
const wait = seconds => mock.timers.tick(seconds * 1000);
async function signUp(username) {
  const call = async (method, path, data, cookie) => {
    const res = await handleApi(new Request('https://test.local' + path, {
      method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: data ? JSON.stringify(data) : undefined
    }), env);
    return { status: res.status, cookie: res.headers.get('set-cookie'), body: await res.json() };
  };
  const cookie = (await call('POST', '/api/register', { username, password: 'test-password' })).cookie.split(';')[0];
  const get = async path => (await call('GET', path, null, cookie)).body;
  return { username, get, post: (path, data) => call('POST', path, data, cookie), call: (m, p, d) => call(m, p, d, cookie),
    progress: () => get('/api/progress'), got: async () => (await get('/api/progress')).achievements.filter(a => a.at).map(a => a.id) };
}
async function play(white, black, result, more) {
  const id = 'GAME-' + (++gid), b = { gid: id, kind: 'chess', result, tc: { min: 5, inc: 0 }, plies: 40, ...more };
  await white.post('/api/games/report', { ...b, color: 'w', opp: black.username });
  return black.post('/api/games/report', { ...b, color: 'b', opp: white.username });
}
async function runFor(player, seconds, score, more) {
  const s = await player.post('/api/progress/run/start', { kind: 'rush', mins: 3, strikes: 3, ...more });
  wait(seconds);
  return player.post('/api/progress/run/end', { id: s.body.id, score });
}
async function befriend(a, b) {
  await a.post('/api/friends/request', { username: b.username });
  await b.post('/api/friends/respond', { username: a.username, accept: true });
}

beforeEach(async () => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) });
  env = { DB: memoryD1([...BASE, 'progress.sql', 'progress.sql']) };   // twice: it must be safe to repeat
  ann = await signUp('ann'); bob = await signUp('bob'); cat = await signUp('cat');
});

test('levels and titles', () => {
  assert.equal(rankOf(0).level, 1);
  assert.equal(rankOf(99).level, 1);
  assert.equal(rankOf(100).level, 2);
  for (let n = 1; n < 60; n++) { assert.equal(rankOf(50 * n * (n - 1)).level, n); if (n > 1) assert.equal(rankOf(50 * n * (n - 1) - 1).level, n - 1); }
  assert.equal(rankOf(0).title, 'Professional Blunderer');
  assert.equal(rankOf(78000).title, 'Stockfish\u2019s Nemesis');
  assert.equal(rankOf(78000).next, null);
});

test('a finished online game gives both players XP and achievements, once', async () => {
  await play(ann, bob, '1-0');
  const a = await ann.progress(), b = await bob.progress();
  assert.deepEqual(await ann.got(), ['online1', 'win1']);
  assert.deepEqual(await bob.got(), ['online1']);
  assert.equal(a.xp, 50 + 25 + 50);
  assert.equal(b.xp, 20 + 25);
  assert.equal((await ann.progress()).xp, a.xp);
});

test('one report alone, or two that disagree, give nothing', async () => {
  await ann.post('/api/games/report', { gid: 'LONELY-1', kind: 'chess', color: 'w', result: '1-0', opp: 'bob', tc: { min: 5, inc: 0 }, plies: 40 });
  assert.equal((await ann.progress()).xp, 0);
  await bob.post('/api/games/report', { gid: 'LONELY-1', kind: 'chess', color: 'b', result: '0-1', opp: 'ann', tc: { min: 5, inc: 0 }, plies: 40 });
  assert.equal((await ann.progress()).xp, 0);
  assert.equal((await bob.progress()).xp, 0);
});

test('farming one friend stops paying after 5 games a day, and very short games never pay', async () => {
  for (let i = 0; i < 4; i++) await play(ann, bob, '1-0', { plies: 4 });
  assert.equal((await ann.progress()).xp, 0);
  for (let i = 0; i < 9; i++) await play(ann, bob, '1-0');
  assert.equal((await ann.progress()).xp, 5 * 50 + 75);
  await play(ann, cat, '1-0');                       // someone else still counts
  assert.equal((await ann.progress()).xp, 6 * 50 + 75 + 100);   // and that was win number 10
  wait(86400);
  await play(ann, bob, '1-0');
  assert.equal((await ann.progress()).xp, 7 * 50 + 175);
});

test('leaving a game gives no XP, and is remembered', async () => {
  const g = { gid: 'RUNAWAY-1', kind: 'chess', tc: { min: 5, inc: 0 } };
  await ann.post('/api/games/beat', { ...g, color: 'w', opp: 'bob' });
  await bob.post('/api/games/beat', { ...g, color: 'b', opp: 'ann' });
  wait(40);
  assert.equal((await ann.post('/api/games/claim', { gid: g.gid, plies: 30 })).body.status, 'final');
  assert.deepEqual(await bob.got(), ['online1', 'flee']);
  assert.equal((await bob.progress()).xp, 25);
  assert.ok((await ann.got()).includes('fled'));
});

test('quick win, giant killer, variants, FPS and battles', async () => {
  env.DB.lite.exec("INSERT INTO ratings SELECT id, 'blitz', 1500, 30 FROM users WHERE username = 'bob'");
  await play(ann, bob, '1-0', { plies: 15 });
  for (const variant of ['atomic', 'koth', 'horde', 'dice', 'fog']) await play(ann, cat, '0-1', { variant, plies: 12 });
  await play(ann, bob, '1-0', { kind: 'fps', plies: 9 });
  await play(ann, bob, '1-0', { kind: 'battle', plies: 0 });
  const got = await ann.got();
  for (const id of ['quick', 'giant', 'variants5', 'fps1', 'battle1']) assert.ok(got.includes(id), id);
  assert.ok(!(await cat.got()).includes('quick'));   // short variant wins are not that achievement
});

test('4-player games count', async () => {
  const seat = (p, s) => p.post('/api/games/four/report', { gid: 'FOURGAME1', seat: s, places: [1, 2, 3, 4], plies: 40 });
  for (const [p, s] of [[ann, 0], [bob, 1], [cat, 2]]) await p.post('/api/games/four/beat', { gid: 'FOURGAME1', seat: s });
  await seat(ann, 0); await seat(bob, 1); await seat(cat, 2);
  assert.ok((await ann.got()).includes('four1'));
  assert.equal((await bob.progress()).xp, 40 + 25);
});

test('solo XP stops at the daily cap and starts again the next day', async () => {
  for (let i = 0; i < 60; i++) await ann.post('/api/progress/solo', { kind: 'puzzle' });
  assert.equal((await ann.progress()).xp, SOLO_CAP);
  assert.equal((await ann.post('/api/progress/solo', { kind: 'bot', won: true })).body.gained, 0);
  wait(86400);
  assert.equal((await ann.post('/api/progress/solo', { kind: 'bot', won: true })).body.gained, 15);
  assert.equal((await ann.post('/api/progress/solo', { kind: 'free money' })).status, 400);
});

test('timed runs: a real one is saved, impossible ones are not', async () => {
  assert.equal((await runFor(ann, 180, 22)).status, 200);
  assert.ok((await ann.got()).includes('rush20'));
  assert.equal((await runFor(bob, 5, 50)).status, 400);          // 50 puzzles in 5 seconds
  assert.equal((await runFor(bob, 600, 50)).status, 400);        // a 3 minute run that took 10
  assert.equal((await runFor(bob, 180, 1.5)).status, 400);
  assert.equal((await bob.post('/api/progress/run/end', { id: 'made-up', score: 40 })).status, 409);
  const s = await bob.post('/api/progress/run/start', { kind: 'rush', mins: 3, strikes: 3 });
  wait(100);
  assert.equal((await ann.post('/api/progress/run/end', { id: s.body.id, score: 9 })).status, 409);   // someone else's run
  assert.equal((await bob.post('/api/progress/run/end', { id: s.body.id, score: 9 })).status, 200);
  assert.equal((await bob.post('/api/progress/run/end', { id: s.body.id, score: 9 })).status, 409);   // twice
  await runFor(ann, 180, 12);                                     // a worse run does not replace the best
  await befriend(ann, bob);
  const r = await ann.get('/api/leaderboard?type=run&kind=rush&mins=3&strikes=3&scope=friends');
  assert.deepEqual(r.rows.map(x => [x.place, x.name, x.value]), [[1, 'ann', 22], [2, 'bob', 9]]);
});

test('endless rush has its own board and does not unlock the timed achievements', async () => {
  assert.equal((await runFor(ann, 1200, 90, { mins: 0 })).status, 200);
  assert.ok(!(await ann.got()).includes('rush10'));
  assert.equal((await ann.get('/api/leaderboard?type=run&kind=rush&mins=0&strikes=3')).rows[0].value, 90);
  assert.deepEqual((await ann.get('/api/leaderboard?type=run&kind=rush&mins=3&strikes=3')).rows, []);
  assert.equal((await ann.post('/api/progress/run/start', { kind: 'arm', mins: 0, strikes: 3 })).status, 400);
  assert.equal((await runFor(ann, 100, 7, { kind: 'arm3', mins: 2 })).status, 200);
});

test('Borrowed Time has a board, and a run can only last as long as its solves pay for', async () => {
  const surv = { kind: 'surv', mins: 1, strikes: 3 }, board = '/api/leaderboard?type=run&kind=surv&mins=1&strikes=3';
  assert.equal((await runFor(ann, 150, 20, surv)).status, 200);
  assert.equal((await ann.progress()).xp, 0);                                // every puzzle already paid its XP
  assert.equal((await ann.get(board)).rows[0].value, 20);
  assert.equal((await runFor(bob, 150, 2, surv)).status, 400);               // two solves buy 8 seconds, not 90
  assert.equal((await runFor(bob, 15, 20, surv)).status, 400);               // too fast
  assert.equal((await runFor(bob, survMost(30) / 1000, 30, surv)).status, 200);
  assert.deepEqual((await ann.get(board)).rows.map(r => r.name), ['ann']);   // bob has not joined the public boards
  for (const odd of [{ mins: 3 }, { mins: 0 }, { strikes: 1 }]) assert.equal((await ann.post('/api/progress/run/start', { ...surv, ...odd })).status, 400);
});

test('strangers appear on the leaderboards only if they chose to, and never past a block', async () => {
  await play(ann, bob, '1-0');
  const names = async (p, scope) => (await p.get('/api/leaderboard?type=xp&scope=' + scope)).rows.map(r => r.name);
  assert.deepEqual(await names(cat, 'all'), []);
  assert.deepEqual(await names(ann, 'all'), ['ann']);             // you can always see yourself
  assert.deepEqual(await names(ann, 'friends'), ['ann']);
  await bob.post('/api/progress/board', { on: true });
  assert.deepEqual(await names(cat, 'all'), ['bob']);
  await bob.post('/api/block', { username: 'cat' });
  assert.deepEqual(await names(cat, 'all'), []);
  await bob.post('/api/unblock', { username: 'cat' });
  await bob.post('/api/progress/board', { on: false });
  assert.deepEqual(await names(cat, 'all'), []);
  await befriend(ann, bob);
  assert.deepEqual(await names(ann, 'friends'), ['ann', 'bob']);
});

test('rating boards need 5 rated games', async () => {
  for (let i = 0; i < 4; i++) await play(ann, bob, '1-0');
  const rows = async () => (await ann.get('/api/leaderboard?type=rating&cls=blitz')).rows;
  assert.equal((await rows()).length, 0);
  await play(ann, bob, '1-0');
  assert.equal((await rows())[0].name, 'ann');
  assert.equal((await ann.call('GET', '/api/leaderboard?type=rating&cls=nonsense')).status, 400);
});

test('browser-reported feats give no XP, and checked achievements cannot be claimed', async () => {
  await ann.post('/api/progress/feat', { ids: ['holyhell', 'win100', 'r1800', 'nope'] });
  assert.deepEqual(await ann.got(), ['holyhell']);
  assert.equal((await ann.progress()).xp, 0);
});

test('friends see the title on a profile, and deleting an account clears everything', async () => {
  await play(ann, bob, '1-0'); await befriend(ann, bob);
  const p = (await bob.get('/api/profile/ann')).progress;
  assert.equal(p.level, 2); assert.equal(p.title, 'Professional Blunderer'); assert.equal(p.done, 2);
  await runFor(ann, 180, 5);
  await ann.post('/api/delete-account', {});
  for (const t of ['progress', 'achievements', 'run_open', 'run_best']) assert.equal(env.DB.lite.prepare(`SELECT COUNT(*) AS c FROM ${t} WHERE user_id = 1`).get().c, 0, t);
  assert.ok((await bob.progress()).xp > 0);
});

test('the rest of the site works before progress.sql has been run', async () => {
  env = { DB: memoryD1(BASE) };
  const x = await signUp('xena'), y = await signUp('yuri');
  assert.equal((await play(x, y, '1-0')).body.rated, true);
  assert.equal((await x.get('/api/profile/xena')).progress, null);
  assert.equal((await x.call('GET', '/api/progress')).status, 503);
  assert.equal((await x.call('GET', '/api/leaderboard?type=xp')).status, 503);
  assert.equal((await x.post('/api/delete-account', {})).status, 200);
});

// ----- together with the owner account (admin.sql) -----
const withOwner = () => env.DB.lite.exec(readFileSync(new URL('./admin.sql', import.meta.url), 'utf8'));
const haunt = (id, at) => env.DB.lite.prepare('INSERT INTO haunts (id, gid, op, created) VALUES (?, ?, ?, ?)').run('h' + id + at, id, '{"do":"clock"}', at);
const idOf = name => env.DB.lite.prepare('SELECT id FROM users WHERE username = ?').get(name).id;

test('a haunted game is unrated and gives no XP or achievements, however often it is worked out again', async () => {
  withOwner();
  haunt('GAME-' + (gid + 1), Date.now());
  const r = await play(ann, bob, '1-0', { plies: 12 });
  assert.equal(r.body.status, 'final'); assert.equal(r.body.rated, false);
  for (const p of [ann, bob]) { assert.equal((await p.progress()).xp, 0); assert.deepEqual(await p.got(), []); }
  await play(ann, bob, '1-0');                                         // the next, untouched game counts as usual
  const xp = (await ann.progress()).xp;
  assert.ok(xp > 0); assert.ok(!(await ann.got()).includes('quick'));

  // the owner haunts something else two months later, which clears out old rows. The old game must not start to count
  wait(90 * 86400);
  const boss = await signUp('boss');
  env.DB.lite.prepare('INSERT INTO admins (user_id, created) VALUES (?, 1)').run(idOf('boss'));
  env.HUB = { idFromName: () => 1, get: () => ({ fetch: async () => Response.json({ sent: 1 }) }) };
  assert.equal((await boss.post('/api/admin/haunt', { do: 'clock', side: 'w', sec: 10, where: 'game' })).status, 200);
  assert.equal((await ann.progress()).xp, xp); assert.ok(!(await ann.got()).includes('quick'));
});

test('feats from a haunted game are not saved', async () => {
  withOwner(); haunt('GAME-FEAT', Date.now());
  await ann.post('/api/progress/feat', { ids: ['holyhell'], gid: 'GAME-FEAT' });
  assert.deepEqual(await ann.got(), []);
  await ann.post('/api/progress/feat', { ids: ['holyhell'], gid: 'GAME-OTHER' });
  assert.deepEqual(await ann.got(), ['holyhell']);
});

test('test players are never on a leaderboard, and the boards work without the owner tables', async () => {
  const names = async (p, q) => (await p.get('/api/leaderboard?' + q)).rows.map(r => r.name).sort();
  for (let i = 0; i < 5; i++) await play(ann, bob, '1-0');
  await runFor(ann, 60, 10); await runFor(bob, 60, 12);
  for (const p of [ann, bob]) await p.post('/api/progress/board', { on: true });
  await befriend(ann, bob);
  const boards = ['type=xp', 'type=rating&cls=blitz', 'type=run&kind=rush&mins=3&strikes=3'];
  const all = boards.flatMap(b => [b, b + '&scope=friends']);
  for (const q of all) assert.deepEqual(await names(ann, q), ['ann', 'bob'], q);
  withOwner();
  for (const q of all) assert.deepEqual(await names(ann, q), ['ann', 'bob'], q);
  env.DB.lite.prepare('INSERT INTO test_players (user_id, created) VALUES (?, 1)').run(idOf('bob'));
  for (const q of all) assert.deepEqual(await names(ann, q), ['ann'], q);
});
