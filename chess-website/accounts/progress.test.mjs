// Tests for achievements, XP and leaderboards.
// Run from the chess-website folder (Node 22.13 or newer, nothing to install):
//   node --test accounts/progress.test.mjs
// Everything runs against a throwaway database in memory. It never touches the live one.
import { test, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './accounts.js';
import { partyFinished, rankOf, survMost, SOLO_CAP, ACHIEVEMENTS, weekOf, weekStart } from './progress.js';
import { bestRun } from './streak.js';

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
  assert.equal((await ann.progress()).xp, 100);                              // only the achievement: every puzzle already paid its XP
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
  await ann.post('/api/progress/feat', { ids: ['holyhell', 'win100', 'r1800', 'rywin', 'nope'] });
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

// ----- the weekly board, picked titles and progress (weekly.sql, tournaments.sql) -----
const sql = f => env.DB.lite.exec(readFileSync(new URL('./' + f, import.meta.url), 'utf8'));
const save = (p, data) => p.call('PUT', '/api/sync', { data: Object.fromEntries(Object.entries(data).map(([k, v]) => ['chessfile.' + k, { v: JSON.stringify(v), t: Date.now() }])) });
const locked = async p => Object.fromEntries((await p.progress()).achievements.filter(a => a.of).map(a => [a.id, [a.n, a.of]]));

test('a week starts on Monday at 06:00 UTC', () => {
  const at = Date.UTC(2026, 11, 28, 6);   // a Monday
  assert.equal(new Date(at).getUTCDay(), 1);
  assert.equal(weekStart(weekOf(at)), at); assert.equal(weekOf(at - 1), weekOf(at) - 1); assert.equal(weekOf(at + 7 * 864e5 - 1), weekOf(at));
});

test('every achievement has its own id and name', () => {
  for (const k of ['id', 'name', 'text']) assert.equal(new Set(ACHIEVEMENTS.map(a => a[k])).size, ACHIEVEMENTS.length, k);
});

test('the weekly board counts play, not achievements, and starts again on Monday', async () => {
  sql('weekly.sql'); sql('weekly.sql'); await befriend(ann, bob);   // Thursday 1 January 2026
  const board = p => p.get('/api/leaderboard?type=week&scope=friends'), list = async p => (await board(p)).rows.map(r => [r.name, r.value]);
  for (let i = 0; i < 7; i++) await play(ann, bob, '1-0');            // only five pay
  assert.deepEqual(await list(ann), [['ann', 250], ['bob', 100]]);
  for (let i = 0; i < 50; i++) await bob.post('/api/progress/solo', { kind: 'puzzle' });   // the daily cap holds here too
  assert.deepEqual(await list(ann), [['bob', 100 + SOLO_CAP], ['ann', 250]]);
  assert.equal((await ann.progress()).week, 250);
  const first = await board(ann);
  assert.equal(first.last, null); assert.equal(first.resets, Date.UTC(2026, 0, 5, 6));
  wait((first.resets - Date.now()) / 1000 - 60);
  assert.equal((await list(ann)).length, 2);
  wait(60);
  assert.deepEqual(await list(ann), []);
  assert.deepEqual((await board(ann)).last, { names: ['bob'], value: 100 + SOLO_CAP });
  assert.equal((await ann.progress()).week, 0);
  await play(ann, bob, '0-1');
  assert.deepEqual(await list(ann), [['bob', 50], ['ann', 20]]);
  assert.ok((await ann.progress()).xp > 250 + 20);                     // nothing is lost from the total
});

test('strangers and last week\u2019s winner are only named when they joined, and blocks count', async () => {
  sql('weekly.sql'); await play(ann, bob, '1-0'); wait(7 * 86400); await play(ann, bob, '1-0');
  const seen = async () => { const r = await cat.get('/api/leaderboard?type=week'); return [r.rows.map(x => x.name), r.last && r.last.names]; };
  assert.deepEqual(await seen(), [[], null]);
  await bob.post('/api/progress/board', { on: true });
  assert.deepEqual(await seen(), [['bob'], ['bob']]);
  await bob.post('/api/block', { username: 'cat' });
  assert.deepEqual(await seen(), [[], null]);
});

test('a game from Sunday that is settled on Monday belongs to last week', async () => {
  sql('weekly.sql'); await befriend(ann, bob); wait((Date.UTC(2026, 0, 5, 6) - Date.now()) / 1000 - 5);
  const b = { gid: 'LATE-GAME', kind: 'chess', result: '1-0', tc: { min: 5, inc: 0 }, plies: 40 };
  await ann.post('/api/games/report', { ...b, color: 'w', opp: 'bob' }); wait(30); await bob.post('/api/games/report', { ...b, color: 'b', opp: 'ann' });
  const r = await ann.get('/api/leaderboard?type=week&scope=friends');
  assert.deepEqual(r.rows, []); assert.deepEqual(r.last, { names: ['ann'], value: 50 });
});

test('haunted games give no weekly XP, and test players are not listed', async () => {
  sql('weekly.sql'); withOwner(); haunt('GAME-' + (gid + 1), Date.now());
  await play(ann, bob, '1-0'); await befriend(ann, bob);
  const names = async () => (await ann.get('/api/leaderboard?type=week&scope=friends')).rows.map(r => r.name);
  assert.deepEqual(await names(), []);
  await play(ann, bob, '1-0');
  assert.deepEqual(await names(), ['ann', 'bob']);
  env.DB.lite.prepare('INSERT INTO test_players (user_id, created) VALUES (?, 1)').run(idOf('bob'));
  assert.deepEqual(await names(), ['ann']);
});

test('a title can be picked once its level is reached, and friends and boards show it', async () => {
  sql('weekly.sql'); await befriend(ann, bob);
  env.DB.lite.prepare('INSERT INTO progress (user_id, online_xp) VALUES (?, ?)').run(idOf('ann'), 4500);   // level 10
  const pick = level => ann.post('/api/progress/title', { level });
  assert.equal((await ann.progress()).title, 'Accidental Tactician');
  assert.equal((await pick(3)).body.title, 'Queen Donor');
  for (const [bad, status] of [[14, 403], [4, 400], ['3', 400], [null, 400], [-1, 400]]) assert.equal((await pick(bad)).status, status, String(bad));
  const p = await ann.progress();
  assert.equal(p.title, 'Queen Donor'); assert.equal(p.pick, 3); assert.equal(p.level, 10);
  const seen = (await bob.get('/api/profile/ann')).progress;
  assert.equal(seen.title, 'Queen Donor'); assert.equal(seen.level, 10); assert.ok(!('pick' in seen));
  assert.equal((await bob.get('/api/leaderboard?type=xp&scope=friends')).rows[0].title, 'Queen Donor');
  assert.equal((await pick(0)).body.title, 'Accidental Tactician');
  await ann.post('/api/delete-account', {});
  for (const t of ['progress', 'title_pick', 'xp_week']) assert.equal(env.DB.lite.prepare(`SELECT COUNT(*) AS c FROM ${t} WHERE user_id = 1`).get().c, 0, t);
});

test('everything else works before weekly.sql has been run', async () => {
  await befriend(ann, bob); await play(ann, bob, '1-0');
  assert.equal((await bob.post('/api/progress/solo', { kind: 'puzzle' })).body.gained, 5);
  const p = await ann.progress();
  assert.equal(p.xp, 125); assert.equal(p.week, null); assert.equal(p.title, 'Professional Blunderer');
  assert.equal((await ann.get('/api/leaderboard?type=xp&scope=friends')).rows.length, 2);
  assert.equal((await ann.call('GET', '/api/leaderboard?type=week')).status, 503);
  assert.equal((await ann.post('/api/progress/title', { level: 1 })).status, 503);
  assert.equal((await ann.post('/api/delete-account', {})).status, 200);
  assert.equal(env.DB.lite.prepare('SELECT COUNT(*) AS c FROM progress WHERE user_id = 1').get().c, 0);
});

test('locked achievements say how far along they are', async () => {
  for (let i = 0; i < 3; i++) await play(ann, bob, '1-0');
  const a = await locked(ann);
  assert.deepEqual(a.win10, [3, 10]); assert.deepEqual(a.end10, [0, 10]);
  for (const id of ['win1', 'giant', 'holyhell', 'draw1', 'r1400']) assert.ok(!(id in a), id);   // done, meaningless, unknown, a single step, too few rated games
  env.DB.lite.exec("INSERT OR REPLACE INTO ratings SELECT id, 'rapid', 1312, 12 FROM users WHERE username = 'ann'");
  assert.deepEqual((await locked(ann)).r1400, [1312, 1400]);
});

test('achievements from what the browser saved: right counts, no XP, and nonsense does no harm', async () => {
  const many = (n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => f(i)));
  await save(ann, {
    train: { end: { ...many(9, i => ['e' + i, { solved: 1 }]), 'own-1': { solved: 4 }, kq: { tries: 3, solved: 0 } }, opn: { ...many(10, i => ['lib/x/' + i, { t: 2, c: 1, m: 0 }]), 'own/1': { c: 1 } },
      rules: many(15, i => ['r' + i, 1]), now: many(20, i => ['p' + i, [i ? 1 : 0, 1]]), test: { kia: [1, 30, 2], caro: [0, 9, 0] } },
    modes: { speed: { rook: { n: 2 } }, time: { w: [0, 1, 0], n: [1, 1, 0] }, knight: { best: 12 }, win: { best: 19 } },
    bot: { crowns: { pip: 2, gary: 1, norm: 0 } }, reviews: [{ id: 'a', a: 96, r: 1500, full: 1 }, { id: 'b', a: 99, r: 1500, full: 0 }],
    streak: { d: [100, 101, 102, 103, 104, 105, 106, 300] }, 'puz.daily': many(4, i => ['2026-01-0' + (i + 1), { ms: 1, miss: 0 }])
  });
  const p = await ann.progress(), got = await ann.got(), a = await locked(ann);
  assert.equal(p.xp, 0);
  assert.deepEqual(got.sort(), ['acc95', 'crown1', 'days7', 'exam1', 'knight10', 'line10', 'ontime1', 'review1', 'rules15', 'speedrun1'].sort());
  assert.deepEqual([a.end10, a.plan20, a.crown6, a.judge20, a.review25, a.daily10, a.line100], [[9, 10], [19, 20], [2, 6], [19, 20], [1, 25], [4, 10], [10, 100]]);
  for (const junk of [null, 5, 'x', [], [null, 1], { end: 7, opn: [null], now: { a: null, b: 'x' }, test: null, crowns: 'x', speed: { a: null }, time: { w: 'x' }, d: 'x' }])
    { await save(bob, { train: junk, modes: junk, bot: junk, reviews: junk, streak: junk, 'puz.daily': junk, puz: junk }); assert.equal((await bob.call('GET', '/api/progress')).status, 200, JSON.stringify(junk)); wait(1); }
});

test('the longest streak, weekends included', () => {
  const mon = 4 + 7 * 100;   // day 4 of 1970 was a Monday
  assert.equal(bestRun(null), 0);
  assert.equal(bestRun({ d: [mon, mon + 1, mon + 2, mon + 3, mon + 4, mon + 7, mon + 9] }), 6);
  assert.equal(bestRun({ d: [mon, mon + 2, mon + 3, mon + 4] }), 3);
});

test('tournaments: taking part, winning, coming last and running one', async () => {
  sql('tournaments.sql'); withOwner();
  const dan = await signUp('dan'), id = Object.fromEntries(['ann', 'bob', 'cat', 'dan'].map(n => [n, idOf(n)]));
  let k = 0;
  const tour = (code, owner, players, games, kind = 'round') => {
    env.DB.lite.prepare("INSERT INTO tours (id, name, owner, kind, tc_min, tc_inc, status, created, ended) VALUES (?, 'x', ?, ?, 5, 0, 'done', 1, ?)").run(code, owner, kind, ++k);
    for (const [u, gone] of players) env.DB.lite.prepare('INSERT INTO tour_players (tour_id, user_id, joined, gone) VALUES (?, ?, 1, ?)').run(code, u, gone || 0);
    for (const [w, b, res, how] of games) env.DB.lite.prepare('INSERT INTO tour_games (gid, tour_id, round, white_id, black_id, paired, due, res, how, ended) VALUES (?, ?, 1, ?, ?, 1, 1, ?, ?, 1)').run('tour' + code + (++k), code, w, b, res, how || 'played');
  };
  const { ann: A, bob: B, cat: C, dan: D } = id, all = [[A], [B], [C], [D]];
  const full = [[A, B, '1-0'], [A, C, '1-0'], [A, D, '1-0'], [B, C, '1-0'], [B, D, '1-0'], [C, D, '1-0']];
  tour('SMALL', A, [[A], [B]], [[A, B, '1-0']]);                                   // two people: taking part counts, winning does not
  assert.deepEqual((await ann.got()).filter(x => /tour|host/.test(x)), ['tour1']);
  tour('GHOST', C, all, full); haunt('tourGHOST' + (k - 5), Date.now());            // ann against bob was tampered with
  assert.ok(!(await ann.got()).includes('tourwin'));
  tour('NOSHOW', A, all, [[A, B, '1-0'], [A, C, '1-0', 'noshow'], [A, D, '1-0', 'noshow']]);
  assert.ok(!(await ann.got()).includes('tourwin'));
  tour('PUZZLE', A, all, full, 'puzzle');
  assert.ok(!(await ann.got()).includes('tourwin'));
  tour('REAL', B, all, full);
  assert.ok((await ann.got()).includes('tourwin')); assert.ok((await dan.got()).includes('tourlast')); assert.ok((await bob.got()).includes('host1'));
  assert.ok(!(await bob.got()).includes('tourwin')); assert.ok(!(await cat.got()).includes('tourlast'));
  assert.deepEqual((await locked(ann)).tour10, [3, 10]);
  assert.equal((await ann.progress()).xp, 25 + 150);
});

test('puzzle races count as tournaments, for those who tried', async () => {
  sql('tournaments.sql'); sql('puzzle-tournaments.sql'); withOwner();
  await signUp('dan'); const id = ['ann', 'bob', 'cat', 'dan'].map(idOf), run = (q, ...x) => env.DB.lite.prepare(q).run(...x);
  const race = (code, scores) => {
    run("INSERT INTO tours (id, name, owner, kind, tc_min, tc_inc, status, created, ended) VALUES (?, 'x', ?, 'puzzle', 0, 0, 'done', 1, 1)", code, id[1]);
    for (const u of id) run('INSERT INTO tour_players (tour_id, user_id, joined, gone) VALUES (?, ?, 1, 0)', code, u);
    scores.forEach((n, i) => n !== null && run('INSERT INTO tour_solves (tour_id, user_id, solved, missed) VALUES (?, ?, ?, 1)', code, id[i], n));
  };
  race('THREE', [9, 5, 3, null]);   // dan never touched a puzzle, so this was no crowd
  assert.deepEqual((await ann.got()).filter(x => /tour|host/.test(x)), ['tour1']);
  assert.ok(!(await bob.got()).includes('host1'));
  race('FOUR', [9, 5, 3, 1]);
  assert.ok((await ann.got()).includes('tourwin')); assert.ok((await bob.got()).includes('host1'));
  assert.deepEqual((await locked(ann)).tour10, [2, 10]);
});

test('secret titles: only for who earned them, and nobody hears about the others', async () => {
  sql('weekly.sql'); await befriend(ann, bob);
  const pick = (p, level) => p.post('/api/progress/title', { level }), text = async p => JSON.stringify(await p.progress());
  assert.deepEqual((await ann.progress()).secret, { of: 14, found: [] });
  assert.deepEqual((await pick(ann, 1001)).body, (await pick(ann, 9999)).body); assert.equal((await pick(ann, 1001)).status, 400);
  assert.ok(!/Elder Abuser|Horse Criminal/.test(await text(ann)));
  await save(ann, { bot: { crowns: { granny: 1 } } });
  assert.ok((await ann.got()).includes('granny'));
  const p = await ann.progress();
  assert.deepEqual(p.secret.found, [{ level: 1001, title: 'Elder Abuser' }]);
  assert.equal(p.achievements.find(a => a.id === 'granny').title, 'Elder Abuser');
  assert.equal(p.title, 'Professional Blunderer');                  // never put on by itself
  assert.equal((await pick(ann, 1001)).body.title, 'Elder Abuser');
  assert.equal((await ann.progress()).title, 'Elder Abuser');
  assert.equal((await bob.get('/api/profile/ann')).progress.title, 'Elder Abuser');
  await play(ann, bob, '1-0');
  const row = (await bob.get('/api/leaderboard?type=xp&scope=friends')).rows.find(r => r.name === 'ann');
  assert.equal(row.title, 'Elder Abuser'); assert.equal(row.level, 2);
  assert.equal((await pick(bob, 1001)).status, 400); assert.ok(!/Elder Abuser/.test(await text(bob)));
  assert.equal((await pick(ann, 0)).body.title, 'Professional Blunderer');
});

test('a secret achievement: hidden until earned, then it brings its title', async () => {
  await befriend(ann, bob);
  const hidden = async p => (await p.progress()).achievements.filter(a => a.hidden), text = async p => JSON.stringify(await p.progress());
  const [h, ...more] = (await hidden(ann)).sort((a, b) => (b.group === 'Feats') - (a.group === 'Feats'));
  assert.deepEqual(more.map(a => a.group), ['Blunderground']); assert.equal(h.name, '???'); assert.equal(h.at, null);
  assert.ok(!/tidy|Nothing Happened|lone king/i.test(await text(ann)));
  await ann.post('/api/progress/feat', { ids: [h.id] }); assert.equal((await hidden(ann)).length, 2);   // its stand-in name opens nothing
  await ann.post('/api/progress/feat', { ids: ['tidy'] });
  const p = await ann.progress(), a = p.achievements.find(a => a.id === 'tidy');
  assert.ok(a.at); assert.equal(a.name, 'As If Nothing Happened'); assert.equal(a.title, 'The Tidy Psychopath'); assert.equal(p.xp, 0);
  assert.equal((await hidden(ann)).length, 1); assert.equal(p.achievements.length, ACHIEVEMENTS.length);
  assert.ok(!/tidy|Nothing Happened|lone king/i.test(await text(bob)));
});

test('every secret title comes with an achievement that exists', async () => {
  const src = readFileSync(new URL('./progress.js', import.meta.url), 'utf8'), ids = [...src.matchAll(/\[10\d\d, '[^']+', '(\w+)'\]/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, 14); for (const id of ids) assert.ok(ACHIEVEMENTS.some(a => a.id === id), id);
});

test('blunder achievements: counted from checked games, quick checks too, and worth no XP', async () => {
  const g = (id, b, k) => ({ id, a: 60, r: 900, full: 0, b, k });
  await save(ann, { reviews: [g('a', 4, 'qrt'), g('b', 6, 'ow'), g('c', 0, 'n'), { id: 'old', a: 50, r: 800, full: 1 }] });
  const got = (await ann.got()).filter(x => x.startsWith('bl')), p = await locked(ann);
  assert.deepEqual(got.sort(), ['bl1', 'bl5', 'blqueen', 'blrow', 'blthrow', 'blearly', 'blwin', 'blnone'].sort());
  assert.deepEqual(p.bl25, [10, 25]); assert.equal((await ann.progress()).xp, 0);
  await save(bob, { reviews: [g('a', -3, 'q'), g('b', 1e9, 'q'), g('c', '7', 5), g('d', 1, { includes: 1 }), g('e', null, 'q')] });
  assert.deepEqual((await bob.got()).filter(x => x.startsWith('bl')), ['bl1']);
});
test('Bughouse and Puzzle Royale pay under the daily cap, and only hand out their own achievements', async () => {
  const uid = env.DB.lite.prepare('SELECT id FROM users WHERE username = ?').get('ann').id, now = Date.now();
  const r = await partyFinished(env.DB, uid, 30, ['rywin', 'win100'], now); assert.equal(r.gained, 30); assert.equal(r.xp, 30 + 75);
  assert.deepEqual(await ann.got(), ['rywin']); await partyFinished(env.DB, uid, 0, ['rywin'], now); assert.equal((await ann.progress()).xp, 105);
  const s = await partyFinished(env.DB, uid, 500, [], now); assert.equal(s.gained, SOLO_CAP - 30); assert.equal((await partyFinished(env.DB, uid, 30, [], now)).gained, 0);
});
