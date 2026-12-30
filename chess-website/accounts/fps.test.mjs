// Tests for FPS Chess on the account: Survival boards, XP against real people, numbers and achievements.
//   node --test accounts/fps.test.mjs
import { test, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './accounts.js';
import { survivalOk, WIN_XP, PAID_WINS, fpsDay } from './fps.js';

const BASE = ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql', 'progress.sql', 'weekly.sql'];
function memoryD1(files) {
  const lite = new DatabaseSync(':memory:');
  for (const f of files) lite.exec(readFileSync(new URL('./' + f, import.meta.url), 'utf8'));
  const prepare = text => { let args = []; const st = { bind: (...a) => { args = a; return st; }, first: async () => lite.prepare(text).get(...args) ?? null, all: async () => ({ results: lite.prepare(text).all(...args) }),
    run: async () => { const r = lite.prepare(text).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } }; return st; };
  return { lite, prepare, batch: async list => { const out = []; for (const s of list) out.push(await s.all()); return out; } };
}
let env, ann, bob, cat;
const wait = s => mock.timers.tick(s * 1000);
async function signUp(username) {
  const call = async (method, path, data, cookie) => { const res = await handleApi(new Request('https://test.local' + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: data ? JSON.stringify(data) : undefined }), env); return { status: res.status, cookie: res.headers.get('set-cookie'), body: await res.json() }; };
  const cookie = (await call('POST', '/api/register', { username, password: 'test-password' })).cookie.split(';')[0];
  return { get: async p => (await call('GET', p, null, cookie)).body, post: (p, d) => call('POST', '/api/progress/' + p, d, cookie), raw: (m, p, d) => call(m, p, d, cookie) };
}
const start = async files => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 7, 12) }); env = { DB: memoryD1(files) }; ann = await signUp('ann'); bob = await signUp('bob'); cat = await signUp('cat'); };
beforeEach(() => start([...BASE, 'fps.sql', 'fps.sql']));
const run = async (p, secs, score, wave, kills, more) => { const s = await p.post('fps/start', { piece: 'q', rules: 2, ...more }); wait(secs); return p.post('fps/end', { id: s.body.id, score, wave, kills }); };
const board = (p, when, scope = 'all') => p.get('/api/leaderboard?type=fps&when=' + when + '&scope=' + scope);
const xp = async p => (await p.get('/api/progress')).xp;

test('Survival: real runs pass, made-up ones do not', () => {
  // [score, wave, kills, seconds] from the bot that plays Survival in the tests of the page
  for (const [s, w, k, t] of [[9789, 5, 43, 106], [8031, 5, 37, 90], [5443, 4, 25, 67], [11178, 5, 41, 97], [12729, 5, 45, 87], [10523, 5, 38, 79], [16443, 5, 61, 89], [6483, 4, 29, 72], [120, 1, 1, 5]]) assert.ok(survivalOk(s, w, k, t * 1000), s + '');
  assert.ok(!survivalOk(9789, 5, 43, 20e3));       // too fast
  assert.ok(!survivalOk(900000, 5, 43, 106e3));    // too many points
  assert.ok(!survivalOk(9789, 12, 43, 900e3));     // wave 12 without the kills
  assert.ok(!survivalOk(9789, 5, 900, 106e3));
  assert.ok(!survivalOk(1.5, 1, 1, 9e9)); assert.ok(!survivalOk(1, 1e9, 1, 9e9)); assert.ok(!survivalOk('9', 1, 1, 9e9));
});
test('Survival boards: this week and all time, opt-in, best run counts, each run once', async () => {
  assert.equal((await run(ann, 100, 9000, 5, 40)).body.record, true);
  assert.equal((await run(ann, 100, 8000, 5, 40)).body.record, false);
  assert.equal((await run(ann, 5, 99999, 9, 99)).status, 400);
  assert.equal((await ann.post('fps/end', { id: 'nope', score: 1, wave: 1, kills: 1 })).status, 409);
  let b = await board(ann, 'week'); assert.deepEqual(b.rows.map(r => [r.name, r.value, r.wave, r.piece, r.me]), [['ann', 9000, 5, 'q', true]]);
  assert.equal((await board(bob, 'all')).rows.length, 0);
  await ann.post('board', { on: true }); assert.equal((await board(bob, 'all')).rows[0].value, 9000);
  wait(8 * 86400); assert.equal((await board(bob, 'week')).rows.length, 0); assert.equal((await board(bob, 'all')).rows.length, 1);
  await run(ann, 100, 7000, 5, 40); assert.equal((await board(bob, 'week')).rows[0].value, 7000); assert.equal((await board(bob, 'all')).rows[0].value, 9000);
});
test('Survival: runs under the new rules, played by the same kind of bot, pass too', () => {
  for (const [s, w, k, t] of [[13348, 5, 41, 83], [17072, 5, 58, 107], [57571, 10, 155, 230], [158705, 15, 367, 362], [211976, 19, 518, 500], [365203, 25, 830, 666], [398733, 26, 845, 650], [31202, 7, 80, 141]]) assert.ok(survivalOk(s, w, k, t * 1000, 2), s + '');
  assert.ok(!survivalOk(30000000, 25, 830, 666e3, 2)); assert.ok(!survivalOk(365203, 25, 830, 200e3, 2));
});
test('Survival boards: old rules, small arenas and big maps stay apart', async () => {
  await run(ann, 100, 9000, 5, 40, { rules: undefined }); await run(ann, 100, 8000, 5, 40); await run(ann, 100, 7000, 5, 40, { big: true });
  const top = async w => (await board(ann, w)).rows.map(r => r.value);
  assert.deepEqual([await top('old'), await top('all'), await top('week'), await top('bigall'), await top('bigweek'), await top('day')], [[9000], [8000], [8000], [7000], [7000], []]);
  assert.equal((await ann.get('/api/progress/fps')).best.score, 8000);
});
test('Survival of the day: one try, kept from wave to wave, gone the next day', async () => {
  const go = p => p.post('fps/day/start', { piece: 'n' }), send = (p, id, score, wave, kills, done) => p.post('fps/day/score', { id, score, wave, kills, done });
  assert.equal((await ann.get('/api/progress/fps/day')).used, false); const a = await go(ann); assert.equal(a.status, 200); assert.equal(a.body.day, fpsDay(Date.now()));
  assert.equal((await go(ann)).status, 409); assert.equal((await ann.get('/api/progress/fps/day')).used, true); assert.equal((await board(ann, 'day')).rows.length, 0);   // no points, no place
  wait(30); assert.equal((await send(ann, a.body.id, 1500, 1, 8)).status, 200); assert.equal((await send(ann, a.body.id, 1200, 1, 8)).status, 200); assert.equal((await board(ann, 'day')).rows[0].value, 1500);
  assert.equal((await send(ann, a.body.id, 999999, 2, 20)).status, 400); assert.equal((await send(bob, a.body.id, 1500, 1, 8)).status, 409); assert.equal((await ann.post('fps/end', { id: a.body.id, score: 1500, wave: 1, kills: 8 })).status, 409);   // not somebody else's, and not on the usual board
  wait(60); assert.equal((await send(ann, a.body.id, 9000, 4, 40, true)).status, 200); assert.equal((await send(ann, a.body.id, 9500, 4, 41, true)).status, 409); assert.equal((await board(ann, 'week')).rows.length, 0);
  await ann.post('board', { on: true }); const b = await board(bob, 'day'); assert.deepEqual([b.rows[0].value, b.last, b.resets > Date.now(), b.resets - Date.now() <= 864e5], [9000, undefined, true, true]);
  wait((b.resets - Date.now()) / 1000 + 5); const c = await board(bob, 'day'); assert.equal(c.rows.length, 0); assert.deepEqual(c.last, { names: ['ann'], value: 9000 });
  const n = await go(ann); assert.equal(n.status, 200); wait(3 * 86400); await go(bob); assert.equal(env.DB.lite.prepare('SELECT COUNT(*) AS c FROM fps_surv WHERE week >= 3000000').get().c, 1);   // old days are cleaned up
});
test('XP only when a winner and a loser report the same match, whoever is first', async () => {
  const a0 = await xp(ann), won = mid => ({ mid, won: true }), lost = mid => ({ mid, won: false });
  assert.deepEqual((await ann.post('fps/add', won('m1234-ABCDE'))).body.match, { waiting: true }); assert.equal(await xp(ann), a0);
  await ann.post('fps/add', won('m1234-ABCDE')); assert.equal(await xp(ann), a0);           // twice yourself is not two people
  await cat.post('fps/add', won('m1234-ABCDE')); assert.equal(await xp(ann), a0);           // two winners, nobody lost
  await bob.post('fps/add', lost('m1234-ABCDE')); assert.equal(await xp(ann), a0 + WIN_XP.m); assert.equal(await xp(bob), 0);
  await bob.post('fps/add', lost('m1234-ABCDE')); assert.equal(await xp(ann), a0 + WIN_XP.m);
  wait(120); await bob.post('fps/add', lost('d777777')); const r = await ann.post('fps/add', won('d777777')); assert.equal(r.body.match.gained, WIN_XP.d);
  await bob.post('fps/add', lost('m9999-ABCDE')); wait(1000); await ann.post('fps/add', won('m9999-ABCDE')); assert.equal(await xp(ann), a0 + WIN_XP.m + WIN_XP.d);   // far too late
});
test('XP: a few wins a day, not in quick succession', async () => {
  const go = async i => { await bob.post('fps/add', { mid: 'mwin' + i, won: false }); await ann.post('fps/add', { mid: 'mwin' + i, won: true }); };
  await go(1); await go(2); assert.equal(await xp(ann), WIN_XP.m);
  for (let i = 3; i < 15; i++) { wait(100); await go(i); } assert.equal(await xp(ann), WIN_XP.m * PAID_WINS);
  assert.equal((await ann.get('/api/progress/fps')).paid, PAID_WINS);
  wait(86400); await go(20); assert.equal(await xp(ann), WIN_XP.m * (PAID_WINS + 1));
});
test('numbers add up, nonsense does no harm, and achievements come without XP', async () => {
  const m = { modes: { flags: { n: 1, w: 1, k: 12, d: 4, h: 3, s: 200, l: 60, f: 5, t: 300 }, surv: { n: 1, k: 40, b: 6, t: 100 }, coop: { n: 1, k: 5, b: 9 }, zom: { n: 1, w: 1, k: 0, d: 1, b: 9 }, one: { n: 1 }, evil: { n: 9 } }, pieces: { q: { n: 1, w: 1, k: 12, d: 4 }, z: { n: 1 } } };
  const r = await ann.post('fps/add', m); assert.deepEqual(r.body.fresh, ['Material Advantage', 'Pawn Storm']); await ann.post('fps/add', m);
  const o = await ann.get('/api/progress/fps'); assert.equal(o.modes.flags.k, 24); assert.equal(o.modes.surv.b, 6); assert.equal(o.modes.coop.b, 9); assert.equal(o.modes.zom.w, 2); assert.ok(!o.modes.zom.b && o.modes.one.n === 2); assert.equal(o.pieces.q.w, 2); assert.ok(!o.modes.evil && !o.pieces.z);
  assert.equal(o.achievements.find(a => a.id === 'fflag25').n, 10); assert.ok(o.achievements.find(a => a.id === 'fk50').at); assert.equal(await xp(ann), 0);
  for (const b of [{ modes: 5 }, { modes: { ffa: { n: -4, k: 'x', t: 1e99 } } }, { pieces: [1] }, { mid: "m'; DROP", won: true }, {}]) assert.equal((await bob.post('fps/add', b)).status, 200);
  assert.ok(!(await bob.post('feat', { ids: ['fk50'] })).body.error); assert.ok(!(await bob.get('/api/progress')).achievements.find(a => a.id === 'fk50').at);
});
test('Return to Sender: secret until earned, and its kills count once', async () => {
  const all = async p => [(await p.get('/api/progress/fps')).achievements, (await p.get('/api/progress')).achievements], text = async p => JSON.stringify(await all(p));
  for (const l of await all(ann)) assert.equal(l.filter(a => a.name === '???' && a.group !== 'Feats').length, 1); assert.ok(!/flate|Return to Sender|already dead|Dead Man/.test(await text(ann)));
  await ann.post('feat', { ids: ['flate'] }); assert.ok(!/flate/.test(await text(ann)));
  const r = await ann.post('fps/add', { modes: { ffa: { n: 1, k: 3 }, late: { k: 1 } } }); assert.deepEqual(r.body.fresh, ['Return to Sender']);
  for (const l of await all(ann)) assert.ok(l.find(a => a.id === 'flate').at); assert.equal(await xp(ann), 0); assert.ok(!/flate/.test(await text(bob)));
  assert.equal((await all(ann))[1].find(a => a.id === 'flate').title, 'Dead Man Throwing');
  const o = await ann.get('/api/progress/fps'); assert.ok(!o.modes.late); assert.equal(o.achievements.find(a => a.id === 'fk50').n, 3);
});
test('without fps.sql everything else keeps working, and a deleted account leaves nothing', async () => {
  await ann.post('fps/add', { modes: { ffa: { n: 1, k: 3 } } }); await run(ann, 100, 9000, 5, 40);
  await ann.raw('POST', '/api/delete-account', { password: 'test-password' });
  for (const t of ['fps_mode', 'fps_piece', 'fps_open', 'fps_surv', 'fps_match']) assert.equal(env.DB.lite.prepare('SELECT COUNT(*) AS c FROM ' + t).get().c, 0);
  await start(BASE); assert.equal((await ann.get('/api/progress')).level, 1); assert.equal((await ann.post('fps/start', { piece: 'q' })).status, 503); assert.ok((await board(ann, 'week')).error); assert.equal((await ann.get('/api/leaderboard?type=xp')).error, undefined);
});
test('mod menu: only an admin gets the code and a pass, and a match with a pass is worth nothing to anybody', async () => {
  env.DB.lite.exec(readFileSync(new URL('./admin.sql', import.meta.url), 'utf8')); env.ASSETS = { fetch: async r => new Response('menu for ' + new URL(r.url).pathname) };
  const ask = (p, gid) => p.raw('POST', '/api/admin/fps', { gid }), id = async p => (await p.get('/api/me')).id, count = () => env.DB.lite.prepare('SELECT COUNT(*) AS c FROM haunts').get().c, mid = 'match-1234-ABCDE';
  assert.equal((await ask(ann, mid)).status, 404); assert.equal((await ann.raw('GET', '/api/admin/fps-menu.js')).status, 404); assert.equal(count(), 0);
  env.DB.lite.prepare('INSERT INTO admins (user_id, created, secret) VALUES (?, 0, 1)').run(await id(ann));
  for (const bad of ['', 'x', 'match-', 'slow12345!', "match-1' OR 1"]) assert.equal((await ask(ann, bad)).status, 400, bad);
  const pass = (await ask(ann, mid)).body.id; assert.match(pass, /^[0-9a-f]{32}$/);
  assert.deepEqual((await bob.get('/api/haunt?id=' + pass)).op, { do: 'fps', id: pass, gid: mid });   // and not a word about who it was
  const a0 = await xp(ann), c0 = await xp(cat); await bob.post('fps/add', { mid, won: false }); await cat.post('fps/add', { mid, won: true }); await ann.post('fps/add', { mid, won: true }); assert.equal(await xp(ann), a0); assert.equal(await xp(cat), c0);
  // a game of chess: only one that this admin is playing, and only while it is going on
  const gid = 'ABCDEabc123', beat = (p, color, opp) => p.raw('POST', '/api/games/beat', { gid, kind: 'fps', color, opp }); assert.equal((await beat(bob, 'w', 'cat')).status, 200); assert.equal((await ask(ann, gid)).status, 409);
  env.DB.lite.prepare('INSERT INTO admins (user_id, created, secret) VALUES (?, 0, 0)').run(await id(bob)); await beat(cat, 'b', 'bob'); assert.equal((await ask(bob, gid)).status, 200);
  for (const [p, color] of [[bob, 'w'], [cat, 'b']]) await p.raw('POST', '/api/games/report', { gid, kind: 'fps', color, result: '1-0', opp: p === bob ? 'cat' : 'bob', plies: 20 });
  const g = env.DB.lite.prepare('SELECT status, rated FROM games WHERE gid = ?').get(gid); assert.equal(g.status, 'final'); assert.equal(g.rated, 0); assert.equal((await ask(bob, gid)).status, 409);
});
test('kills with every gun: they add up, stay out of the pieces, and nonsense does no harm', async () => {
  await ann.post('fps/add', { modes: { ffa: { n: 1, k: 9 } }, pieces: { p: { n: 1, k: 9 } }, guns: { p: 5, rev: 4, bazooka: 99, k: -3, n: 'x' } }); await ann.post('fps/add', { guns: { rev: 60 } }); await ann.post('fps/add', { guns: 'all of them' });
  const r = await ann.get('/api/progress/fps'); assert.deepEqual(r.guns, { p: 5, rev: 64 }); assert.deepEqual(Object.keys(r.pieces), ['p']); assert.equal(r.pieces.p.k, 9); assert.deepEqual((await bob.get('/api/progress/fps')).guns, {});
  await ann.post('fps/add', { guns: { rev: 1e9 } }); assert.equal((await ann.get('/api/progress/fps')).guns.rev, 5064); assert.equal(await xp(ann), 0);
});
test('obstacle run: a time has to fit the clock and the course, every course has its own boards, and Survival never sees them', async () => {
  const RUNS = (await import('../public/fps/courselist.js')).RUNS, go = async (p, course, ms, secs = ms / 1000 + 1, piece = 'n') => { const id = (await p.post('fps/run/start', { course, piece: 'q' })).body.id; wait(secs); return p.post('fps/run/end', { id, piece, ms }); };
  assert.equal((await ann.post('fps/run/start', { course: 'toString', piece: 'q' })).status, 400); assert.equal((await ann.post('fps/run/start', { course: 'roofs', piece: 'x' })).status, 400); assert.equal((await ann.post('fps/run/end', { id: 'oroofs-1.x', piece: 'q', ms: 40000 })).status, 409);
  assert.equal((await go(ann, 'roofs', RUNS.roofs.least - 1, 60)).status, 400); assert.equal((await go(ann, 'roofs', 40000, 20)).status, 400); assert.equal((await go(ann, 'roofs', 40000.5, 60)).status, 400);
  assert.equal((await go(ann, 'roofs', 40000)).body.record, true); assert.equal((await go(ann, 'roofs', 41000)).body.record, false); assert.equal((await go(ann, 'roofs', 39000, 60, 'r')).body.record, true); await go(bob, 'roofs', 38000);
  await ann.raw('POST', '/api/progress/board', { on: true }); let r = await board(ann, 'run0'); assert.deepEqual(r.rows.map(x => [36e5 - x.value, x.piece]), [[39000, 'r']]);   // bob has not chosen to be seen
  await bob.raw('POST', '/api/progress/board', { on: true }); r = await board(ann, 'run0w'); assert.deepEqual(r.rows.map(x => 36e5 - x.value), [38000, 39000]); assert.equal((await board(ann, 'run1')).rows.length, 0);
  await go(ann, 'day', 30000); assert.equal((await board(ann, 'runday')).rows.length, 1); const id = (await ann.post('fps/run/start', { course: 'day', piece: 'q' })).body.id; wait(86400 - 60); assert.equal((await ann.post('fps/run/end', { id, piece: 'q', ms: 30000 })).status, 400); assert.equal((await board(ann, 'runday')).rows.length, 0);
  const o = await ann.get('/api/progress/fps'); assert.equal(o.best, null); assert.equal(o.week, null); assert.equal((await board(ann, 'all')).rows.length, 0); assert.equal(await xp(ann), 0);
  assert.equal((await ann.post('fps/end', { id: (await ann.post('fps/run/start', { course: 'roofs', piece: 'q' })).body.id, score: 1, wave: 1, kills: 0 })).status, 409);
  await ann.post('fps/add', { modes: { run: { n: 1, w: 1, t: 40 }, cup: { n: 1, k: 3 } } }); const m = (await ann.get('/api/progress/fps')).modes; assert.equal(m.run.w, 1); assert.equal(m.cup.k, 3);
});
