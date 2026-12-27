// Tests for tournaments made by players.
// Run from the chess-website folder: node --test accounts/tournaments.test.mjs
// Everything runs against a throwaway database in memory, with a clock that the test moves by hand.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './accounts.js';
import { schedule, standings, pairArena, puzzleTable, highlights } from './tour-rules.js';

const BEFORE = ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql', 'progress.sql', 'admin.sql', 'recovery.sql', 'lookup.sql', 'logins.sql'];
const SEC = 1000, MIN = 60 * SEC, real = Date.now;
let env, lite, now, sent;
function start(files) {
  lite = new DatabaseSync(':memory:'); now = 1.8e12; Date.now = () => now; sent = [];
  for (const f of files) lite.exec(readFileSync(new URL('./' + f, import.meta.url), 'utf8'));
  const prepare = text => {
    let args = [];
    const st = { bind: (...a) => { args = a; return st; }, first: async () => lite.prepare(text).get(...args) ?? null, all: async () => ({ results: lite.prepare(text).all(...args) }),
      run: async () => { const results = lite.prepare(text).all(...args), m = lite.prepare('SELECT changes() AS c, last_insert_rowid() AS id').get(); return { results, meta: { changes: m.c, last_row_id: m.id } }; } };
    return st;
  };
  const batch = list => Promise.all(list.map(s => s.run()));   // nothing can come in between, like D1
  const HUB = { idFromName: () => 1, get: () => ({ fetch: async (url, o) => { const b = JSON.parse(o.body); if (url.endsWith('/seen')) return Response.json([]); if (b.msg) sent.push(b); return Response.json({ sent: (b.to || []).length }); } }) };
  const ASSETS = { fetch: async url => new Response(readFileSync(new URL('../public' + new URL(url).pathname, import.meta.url))) };
  env = { DB: { prepare, batch }, HUB, ASSETS };
}
beforeEach(() => start([...BEFORE, 'tournaments.sql', 'puzzle-tournaments.sql']));
afterEach(() => { Date.now = real; });

async function player(name) {
  let cookie = '';
  const call = async (method, path, data) => {
    const r = await handleApi(new Request('https://test.local' + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: data ? JSON.stringify(data) : undefined }), env);
    for (const line of r.headers.getSetCookie()) if (line.startsWith('cf_session=')) cookie = line.split(';')[0];
    return { status: r.status, body: await r.json() };
  };
  const p = { name, get: x => call('GET', x), post: (x, b = {}) => call('POST', x, b) };
  p.t = async (id, what, b) => { const r = what ? await p.post(`/api/tournaments/${id}/${what}`, b) : await p.get(`/api/tournaments/${id}?here=1`); assert.equal(r.status, 200, name + ' ' + what + ': ' + JSON.stringify(r.body)); return r.body; };
  p.make = async o => { const r = await p.post('/api/tournaments', { name: 'Friday Fights', kind: 'round', tc: { min: 3, inc: 2 }, variant: 'std', mins: 30, ...o }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.id; };
  if (name) { const r = await call('POST', '/api/register', { username: name, password: 'password-' + name }); assert.equal(r.status, 200); p.id = r.body.id; }
  return p;
}
async function crowd(names) { const out = []; for (const n of names) out.push(await player(n)); return out; }
const body = (p, g, extra) => ({ gid: g.gid, kind: 'chess', color: g.color, opp: g.opp, tc: { min: 3, inc: 2 }, ...extra });
const beat = (p, g) => p.post('/api/games/beat', body(p, g));
const report = (p, g, result) => p.post('/api/games/report', body(p, g, { result, plies: 30, pgn: '1. e4 *' }));
// play the open game of p to the end. how: 'w', 'b' or 'd'
async function play(id, a, all, how) {
  const g = (await a.t(id)).game, b = all.find(x => x.name === g.opp), h = (await b.t(id)).game;
  assert.equal(h.gid, g.gid); assert.notEqual(h.color, g.color);
  await a.t(id, 'ready', { gid: g.gid }); await b.t(id, 'ready', { gid: g.gid });
  assert.equal((await beat(a, g)).status, 200); assert.equal((await beat(b, h)).status, 200);
  assert.equal((await a.t(id)).game.begun, true);
  const res = { w: '1-0', b: '0-1', d: '1/2-1/2' }[how];
  await report(a, g, res); const r = await report(b, h, res); assert.equal(r.body.status, 'final');
  return r.body;
}

test('the schedule: everybody meets everybody, nobody plays twice in a round, colors are fair', () => {
  for (let n = 2; n <= 10; n++) for (const twice of [false, true]) {
    const s = schedule(n, twice), met = new Map(), white = Array(n).fill(0);
    assert.equal(s.length, (n % 2 ? n : n - 1) * (twice ? 2 : 1));
    for (const round of s) {
      assert.equal(new Set(round.flat()).size, round.length * 2); assert.equal(round.length, Math.floor(n / 2));
      for (const [a, b] of round) { white[a]++; const k = Math.min(a, b) + '-' + Math.max(a, b); met.set(k, (met.get(k) || 0) + 1); }
    }
    assert.equal(met.size, n * (n - 1) / 2); assert.ok([...met.values()].every(v => v === (twice ? 2 : 1)));
    assert.ok(Math.max(...white) - Math.min(...white) <= (twice ? 0 : 1), n + ': ' + white);
  }
});

const P = (...ids) => ids.map(i => ({ user_id: i, joined: i, gone: 0, looking: 1, seen: 1e6 }));
const G = (w, b, res, at, how = 'played') => ({ white_id: w, black_id: b, res, how, ended: at, paired: at, round: at });
test('points in an arena: the third win in a row counts double', () => {
  const t = { kind: 'arena' }, s = standings(t, P(1, 2), [G(1, 2, '1-0', 1), G(2, 1, '0-1', 2), G(1, 2, '1-0', 3), G(1, 2, '1/2-1/2', 4), G(1, 2, '1-0', 5), G(1, 2, '0-0', 6, 'void')]);
  assert.deepEqual(s[0].form, [2, 2, 4, 2, 2]); assert.equal(s[0].pts, 12); assert.equal(s[1].pts, 1); assert.equal(s[0].n, 5);
});
test('points when everyone plays everyone, and how ties are broken', () => {
  const s = standings({ kind: 'round' }, P(1, 2, 3, 4), [G(1, 2, '1-0', 1), G(3, 4, '1-0', 1), G(2, 3, '1-0', 2), G(4, 1, '1-0', 2), G(1, 3, '1/2-1/2', 3), G(2, 4, '1/2-1/2', 3)]);
  assert.deepEqual(s.map(r => r.pts), [1.5, 1.5, 1.5, 1.5]);
  assert.deepEqual(standings({ kind: 'round' }, P(1, 2), [G(1, 2, '1/2-1/2', 1)]).map(r => r.place), [1, 1]);
  const full = standings({ kind: 'round' }, P(1, 2, 3), [G(1, 2, '1-0', 1), G(2, 3, '1-0', 2), G(3, 1, '0-0', 3)]);
  assert.deepEqual(full.map(r => [r.uid, r.pts, r.l]), [[1, 1, 1], [2, 1, 1], [3, 0, 2]]);   // 1 beat somebody with a point
});
test('arena pairings avoid the last opponent while there is somebody else', () => {
  const p = P(1, 2, 3).map(x => ({ ...x, looking: 1000 })), games = [G(1, 2, '1-0', 5)], order = standings({ kind: 'arena' }, p, games);
  assert.ok(pairArena(p, order, games, 0, 1500).every(x => x.includes(3)));
  assert.equal(pairArena(p.slice(0, 2), order, games, 2, 1500).length, 0);        // the third is still playing: wait a little
  assert.equal(pairArena(p.slice(0, 2), order, games, 2, 1000 + 20e3).length, 1); // but not forever
  assert.equal(pairArena(p.slice(0, 2), order, games, 0, 1500).length, 1);        // only two people: go again
  assert.equal(pairArena(p.slice(0, 2), order, games, 0, 1500, new Set(['1|2', '2|1'])).length, 0);
});

test('four friends, everyone plays everyone, casual', async () => {
  const all = await crowd(['ann', 'bob', 'cat', 'dan']), [ann, bob, cat, dan] = all, id = await ann.make();
  assert.equal((await dan.get('/api/tournaments')).body.live.length, 0);   // invite only: not on the list
  for (const p of [bob, cat, dan]) await p.t(id, 'join');
  assert.equal((await bob.post(`/api/tournaments/${id}/start`)).status, 403);
  let v = await ann.t(id, 'start');
  assert.equal(v.status, 'on'); assert.equal(v.round, 1); assert.equal(v.rounds, 3); assert.equal(v.games.length, 2); assert.ok(sent.length);
  assert.equal(v.game.due, now + 3 * MIN); assert.equal(v.games[0].gid.startsWith('tour' + id), true); assert.equal((await bob.t(id)).games[0].gid, undefined);
  assert.equal((await (await player('eve')).post(`/api/tournaments/${id}/join`)).status, 409);
  const name = { ann: 4, bob: 3, cat: 2, dan: 1 };   // the stronger one always wins
  for (let r = 1; r <= 3; r++) {
    const done = new Set();
    for (const p of all) { const g = (await p.t(id)).game; if (!g || done.has(p.name) || g.gid && done.has(g.opp)) continue; done.add(p.name); 
      const mine = name[p.name] > name[g.opp]; const out = await play(id, p, all, (g.color === 'w') === mine ? 'w' : 'b'); assert.equal(out.rated, false); }
    v = await ann.t(id); if (r < 3) assert.equal(v.round, r + 1);
  }
  assert.equal(v.status, 'done'); assert.deepEqual(v.table.map(x => [x.name, x.pts, x.place]), [['ann', 3, 1], ['bob', 2, 2], ['cat', 1, 3], ['dan', 0, 4]]);
  assert.equal(lite.prepare('SELECT COUNT(*) AS c FROM ratings').get().c, 0);
  const past = (await dan.get('/api/tournaments')).body.past[0]; assert.deepEqual([past.winners, past.place], [['ann'], 4]);
  // the games are in everybody's history, without a rating change
  assert.equal((await ann.get('/api/games')).body.games.length, 3);
});

test('a rated tournament changes ratings', async () => {
  const all = await crowd(['ann', 'bob']), id = await all[0].make({ rated: true }); await all[1].t(id, 'join'); await all[0].t(id, 'start');
  assert.equal((await play(id, all[0], all, 'w')).rated, true);
  assert.deepEqual(lite.prepare('SELECT rating FROM ratings ORDER BY rating').all().map(r => r.rating), [1180, 1220]);
});

test('no-shows lose, and after two in a row they are out', async () => {
  const all = await crowd(['ann', 'bob', 'cat']), [ann, bob, cat] = all, id = await ann.make({ twice: true });
  await bob.t(id, 'join'); await cat.t(id, 'join'); await ann.t(id, 'start');
  let v; for (let i = 0; i < 12 && (v = await ann.t(id)).status === 'on'; i++) {   // cat never answers
    for (const p of [ann, bob]) { const g = (await p.t(id)).game; if (g && g.opp === 'cat') await p.t(id, 'ready', { gid: g.gid }); }
    const g = (await ann.t(id)).game; if (g && g.opp === 'bob') { await play(id, ann, all, 'd'); continue; }
    now += 60 * SEC; await ann.t(id); await bob.t(id); 
  }
  assert.equal(v.status, 'done'); const c = v.table.find(x => x.name === 'cat');
  assert.equal(c.pts, 0); assert.equal(c.l, 4); assert.equal(c.gone, true); assert.deepEqual(v.table.filter(x => x !== c).map(x => x.pts), [3, 3]);
});
test('nobody comes back: it ends by itself', async () => {
  const [ann, bob] = await crowd(['ann', 'bob']), id = await ann.make({ twice: true }); await bob.t(id, 'join'); await ann.t(id, 'start');
  let v; for (let i = 0; i < 4; i++) { now += 10 * MIN; v = (await (await player('')).get('/api/tournaments/' + id)).body; }
  assert.equal(v.status, 'done'); assert.ok(v.table.every(x => x.pts === 0));
});

test('someone leaves in the middle of a game', async () => {
  const all = await crowd(['ann', 'bob']), [ann, bob] = all, id = await ann.make(); await bob.t(id, 'join');
  const g = (await ann.t(id, 'start')).game, h = (await bob.t(id)).game;
  await beat(ann, g); await beat(bob, h); now += 40 * SEC; await beat(ann, g);
  assert.equal((await ann.post('/api/games/claim', { gid: g.gid, plies: 12 })).body.ok, true);
  const v = await ann.t(id); assert.equal(v.status, 'done'); assert.equal(v.games[0].how, 'left'); assert.equal(v.table[0].name, 'ann');
});
test('one report is enough after a while, and a lie is settled by the creator', async () => {
  const all = await crowd(['ann', 'bob', 'cat', 'dan']), id = await all[0].make(); for (const p of all.slice(1)) await p.t(id, 'join'); await all[0].t(id, 'start');
  const pair = async p => { const g = (await p.t(id)).game, q = all.find(x => x.name === g.opp); return [p, g, q, (await q.t(id)).game]; };
  const [a, ag, b, bg] = await pair(all[0]); await beat(a, ag); await beat(b, bg); await report(a, ag, '1-0');
  const rest = all.filter(p => p !== a && p !== b), [c, cg, d, dg] = await pair(rest[0]); await beat(c, cg); await beat(d, dg); await report(c, cg, '1-0'); await report(d, dg, '0-1');
  let v = await all[0].t(id); assert.equal(v.round, 1); assert.equal(v.games.filter(g => g.argued).length, 1);
  now += 2 * MIN + SEC; v = await all[0].t(id); assert.equal(v.games.find(g => g.gid === ag.gid).res, '1-0'); assert.equal(v.round, 1);
  assert.equal((await b.name === 'ann' ? await a.post(`/api/tournaments/${id}/result`, { gid: cg.gid, res: '1-0' }) : await b.post(`/api/tournaments/${id}/result`, { gid: cg.gid, res: '1-0' })).status, 403);
  v = await all[0].t(id, 'result', { gid: cg.gid, res: '0-1' }); assert.equal(v.round, 2); assert.equal(v.games.find(g => g.gid === cg.gid).how, 'set');
});

test('nobody else can use the id of a tournament game, and colors can\u2019t be swapped', async () => {
  const [ann, bob, eve] = await crowd(['ann', 'bob', 'eve']), id = await ann.make({ rated: true }); await bob.t(id, 'join'); const g = (await ann.t(id, 'start')).game;
  assert.equal((await beat(eve, { ...g, opp: 'ann', color: 'w' })).status, 409);
  assert.equal((await beat(ann, { ...g, color: g.color === 'w' ? 'b' : 'w' })).status, 409);
  assert.equal((await report(ann, { ...g, gid: 'tour' + id + 'madeitupxx' }, '1-0')).status, 409);
  const spy = await eve.t(id); assert.equal(spy.game, null); assert.ok(!JSON.stringify(spy).includes(g.gid));
});

test('an arena: look, get paired, play, look again, until the time is up', async () => {
  const all = await crowd(['ann', 'bob', 'cat']), [ann, bob, cat] = all, id = await ann.make({ kind: 'arena', mins: 15, open: true });
  assert.equal((await cat.get('/api/tournaments')).body.live.length, 1);
  await bob.t(id, 'join'); let v = await ann.t(id, 'start'); assert.equal(v.ends, now + 15 * MIN); assert.equal(v.game, null);
  await ann.t(id, 'look'); assert.equal((await ann.t(id)).game, null); v = await bob.t(id, 'look'); assert.equal(v.game.opp, 'ann');
  await cat.t(id, 'join'); await cat.t(id, 'look');                                     // late, still welcome
  await play(id, bob, all, v.game.color === 'w' ? 'w' : 'b'); now += 10 * SEC;
  await ann.t(id, 'look'); v = await cat.t(id); assert.equal(v.game.opp, 'ann');
  await bob.t(id, 'look'); now += 50 * SEC; await bob.t(id); v = await cat.t(id);       // neither said ready: no result, nobody punished
  assert.equal(v.games.length, 1); assert.equal(v.game, null); assert.equal(v.looking, false); assert.equal(v.table.find(x => x.name === 'cat').form.length, 0);
  await cat.t(id, 'look'); v = await bob.t(id); assert.equal(v.game.opp, 'cat');
  now += 5 * SEC; await beat(bob, v.game); const h = (await cat.t(id)).game; await beat(cat, h);
  now += 15 * MIN; await beat(bob, v.game); v = await cat.t(id); assert.equal(v.status, 'on');   // the last game still counts
  const res = h.color === 'w' ? '1-0' : '0-1'; await report(cat, h, res); await report(bob, { ...h, opp: 'cat', color: h.color === 'w' ? 'b' : 'w' }, res);
  v = await cat.t(id); assert.equal(v.status, 'done'); assert.deepEqual(v.table.map(x => x.pts), [2, 2, 0]);
});
test('a planned arena starts on time even if nobody looks, and a forgotten one is called off', async () => {
  const [ann, bob] = await crowd(['ann', 'bob']), at = now + 10 * MIN, id = await ann.make({ kind: 'arena', mins: 30, starts: at }); await bob.t(id, 'join');
  now = at + 2 * MIN; let v = await bob.t(id); assert.equal(v.status, 'on'); assert.equal(v.ends, at + 30 * MIN);
  now = at + 31 * MIN; await ann.get('/api/tournaments'); v = await bob.t(id); assert.equal(v.status, 'off');
  assert.equal((await ann.post('/api/tournaments', { name: 'x y z', kind: 'arena', mins: 30, tc: { min: 3, inc: 2 }, variant: 'std', starts: now - 1 })).status, 400);
});
test('two requests at the same moment make one set of pairings', async () => {
  const all = await crowd(['ann', 'bob', 'cat', 'dan']), id = await all[0].make({ starts: now + MIN }); for (const p of all.slice(1)) await p.t(id, 'join');
  now += 2 * MIN; await Promise.all([...all, ...all].map(p => p.t(id)));
  assert.equal(lite.prepare('SELECT COUNT(*) AS c FROM tour_games').get().c, 2);
});

test('limits, bad input, removing players, cancelling', async () => {
  const [ann, bob] = await crowd(['ann', 'bob']), good = { name: 'abc', kind: 'round', tc: { min: 3, inc: 2 }, variant: 'std' };
  for (const bad of [{ name: ' a ' }, { tc: { min: 7, inc: 7 } }, { variant: 'fourp' }, { kind: 'arena', mins: 7 }]) assert.equal((await ann.post('/api/tournaments', { ...good, ...bad })).status, 400);
  const id = await ann.make({ name: 'A\u0000  B\u202e C' }); assert.equal((await ann.t(id)).name, 'A B C');
  await bob.t(id, 'join'); assert.equal((await ann.t(id, 'remove', { name: 'BOB' })).table.length, 1); assert.equal((await bob.post(`/api/tournaments/${id}/join`)).status, 403);
  assert.equal((await ann.post(`/api/tournaments/${id}/start`)).status, 409);
  await ann.make(); await ann.make(); assert.equal((await ann.post('/api/tournaments', good)).status, 409);
  assert.equal((await ann.t(id, 'cancel')).status, 'off'); await ann.make();
  assert.equal((await ann.get('/api/tournaments/ABCDEFGH')).status, 404); assert.equal((await ann.get('/api/tournaments/%27')).status, 404);
  const guest = await player(''); assert.equal((await guest.get('/api/tournaments/' + id)).status, 200); assert.equal((await guest.post(`/api/tournaments/${id}/join`)).status, 401); assert.equal((await guest.get('/api/tournaments')).status, 401);
  const full = await bob.make(), many = await crowd('abcdefghij'.split('').map(c => 'p_' + c));
  const got = await Promise.all(many.map(p => p.post(`/api/tournaments/${full}/join`))); assert.equal(got.filter(r => r.status === 200).length, 9);
});
test('inviting friends', async () => {
  const [ann, bob] = await crowd(['ann', 'bob']), id = await ann.make();
  assert.equal((await ann.post(`/api/tournaments/${id}/invite`, { name: 'bob' })).status, 403);
  lite.exec(`INSERT INTO friends VALUES (${1}, ${2}, 0), (${2}, ${1}, 0)`);
  assert.equal((await ann.t(id, 'invite', { name: 'bob' })).there, true); assert.equal(sent.at(-1).msg.what, 'invite');
});
test('deleting an account in the middle, and a site where the database step was not run', async () => {
  const all = await crowd(['ann', 'bob', 'cat']), id = await all[0].make(); for (const p of all.slice(1)) await p.t(id, 'join'); await all[0].t(id, 'start');
  assert.equal((await all[2].post('/api/delete-account')).status, 200);
  const v = await all[0].t(id); assert.ok(v.table.some(x => x.name === 'Deleted player' && x.gone));
  start(BEFORE); const eve = await player('eve');
  assert.equal((await eve.get('/api/tournaments')).status, 503); assert.equal((await eve.post('/api/games/beat', { gid: 'ABCDEF123', color: 'w', opp: 'nobody' })).status, 404);
  assert.equal((await eve.post('/api/delete-account')).status, 200);
});

// ----- puzzle races -----
const race = o => ({ kind: 'puzzle', mins: 10, open: true, ...o });
test('a puzzle race: the same puzzles for everybody, and not before the start', async () => {
  const [ann, bob, cat] = await crowd(['ann', 'bob', 'cat']), id = await ann.make(race()); await bob.t(id, 'join');
  assert.equal((await bob.get(`/api/tournaments/${id}/puzzles`)).status, 409); assert.equal((await bob.post(`/api/tournaments/${id}/solve`, { marks: '1' })).status, 409);
  assert.equal(lite.prepare('SELECT rated FROM tours').get().rated, 0);
  let t = await ann.t(id, 'start'); assert.equal(t.status, 'on'); assert.equal(t.began, now + 8 * SEC); assert.equal(t.ends - t.began, 10 * MIN);
  const [p, q] = [(await ann.get(`/api/tournaments/${id}/puzzles`)).body, (await bob.get(`/api/tournaments/${id}/puzzles`)).body];
  assert.equal(p.list.length, 90); assert.deepEqual(p.list, q.list); assert.equal(new Set(p.list.map(x => x.id)).size, 90); assert.ok(p.list[0].rating < 600 && p.list[89].rating > 2400); assert.ok(p.list[0].moves.length > 1 && p.list[0].themes.length);
  assert.equal((await cat.get(`/api/tournaments/${id}/puzzles`)).status, 409); assert.equal((await (await player()).get(`/api/tournaments/${id}/puzzles`)).status, 401);
  now += 8 * SEC; const solve = (who, marks, last, more) => who.post(`/api/tournaments/${id}/solve`, { marks, last, ...more });
  assert.equal((await solve(ann, '1'.repeat(30), 100)).status, 400);   // thirty in no time
  now += MIN; assert.equal((await solve(ann, '1101', 55000)).status, 200); assert.equal((await solve(bob, '111', 50000)).status, 200);
  assert.equal((await solve(ann, '1111', 55000)).status, 400);   // no taking back a mistake
  assert.equal((await solve(ann, '110', 40000)).status, 400);
  t = await cat.t(id, 'join'); assert.deepEqual(t.table.map(r => [r.name, r.place, r.solved, r.missed]), [['bob', 1, 3, 0], ['ann', 2, 3, 1], ['cat', 3, 0, 0]]);
  assert.deepEqual((await ann.get(`/api/tournaments/${id}/puzzles`)).body.marks, '1101');   // a reload goes on where it was
  now = t.ends - 1000; await solve(ann, '11011', 9 * MIN); now += 11 * SEC; assert.equal((await solve(bob, '1111', 99 * MIN)).status, 200);   // on its way when the time ran out
  assert.equal((await bob.t(id)).table.find(r => r.name === 'bob').last, 10 * MIN);
  now += 6 * SEC; t = await ann.t(id); assert.equal(t.status, 'done'); assert.deepEqual(t.table.map(r => r.name), ['bob', 'ann', 'cat']); assert.deepEqual(t.facts.streak, { a: 'bob', n: 4 });
  assert.equal((await solve(ann, '110111', 1)).status, 409);
  const past = (await ann.get('/api/tournaments')).body.past[0]; assert.deepEqual(past.winners, ['bob']); assert.equal(past.place, 2); assert.equal(past.kind, 'puzzle');
});
test('a puzzle race ends early when everybody has stopped, and is off when nobody tried', async () => {
  const [ann, bob] = await crowd(['ann', 'bob']), id = await ann.make(race({ mins: 5 })); await bob.t(id, 'join'); await ann.t(id, 'start'); now += 30 * SEC;
  await ann.t(id, 'solve', { marks: '11', last: 9000, done: true }); assert.equal((await ann.t(id)).status, 'on');
  await ann.t(id, 'solve', { marks: '1111', last: 9000 }); assert.equal((await ann.t(id)).table[0].solved, 2);   // stopped is stopped
  assert.equal((await bob.t(id, 'solve', { marks: '1', last: 9000, done: true })).status, 'done');
  const two = await ann.make(race({ mins: 5 })); await ann.t(two, 'start'); now += 6 * MIN; assert.equal((await ann.t(two)).status, 'off');
  const late = await ann.make(race({ starts: now + MIN })); now += 17 * MIN; assert.equal((await ann.t(late)).status, 'off');
  const cut = await ann.make(race()); await ann.t(cut, 'start'); now += MIN; await ann.t(cut, 'solve', { marks: '1', last: 5 }); assert.equal((await ann.t(cut, 'cancel')).status, 'done');
});
test('puzzle races: bad requests, and a database without their tables', async () => {
  const [ann] = await crowd(['ann']); assert.equal((await ann.post('/api/tournaments', { name: 'Race', ...race({ mins: 7 }) })).status, 400);
  start([...BEFORE, 'tournaments.sql']); const [bob] = await crowd(['bob']), r = await bob.post('/api/tournaments', { name: 'Race', ...race() });
  assert.equal(r.status, 503); assert.match(r.body.error, /puzzle-tournaments\.sql/); await bob.make({}); assert.equal((await bob.get('/api/tournaments')).body.live.length, 1);   // the other kinds do not notice
});
test('the order of a puzzle race', () => {
  const S = (user_id, solved, missed, last_ms) => ({ user_id, solved, missed, last_ms, marks: '' }), t = puzzleTable(P(1, 2, 3, 4, 5, 6), [S(1, 5, 2, 9), S(2, 5, 1, 99), S(3, 5, 1, 50), S(5, 0, 3, 0), S(6, 5, 1, 50)]);
  assert.deepEqual(t.map(r => [r.uid, r.place]), [[3, 1], [6, 1], [2, 3], [1, 4], [5, 5], [4, 6]]);
});

// ----- the podium -----
const H = (w, b, res, at, plies, wr, br) => ({ ...G(w, b, res, at), plies, w_before: wr, b_before: br });
test('facts for the podium: longest game, biggest upset, best run', () => {
  const t = { kind: 'round' }, f = highlights(t, P(1, 2, 3), [H(1, 2, '1-0', 1, 41), H(3, 1, '1-0', 2, 90), H(1, 3, '1/2-1/2', 3, 120), H(2, 3, '0-1', 4, 9), { ...G(1, 2, '1-0', 5, 'noshow'), plies: null }], new Map([[1, 1500], [3, 1200]]));
  assert.deepEqual(f.longest, { a: 1, b: 3, draw: true, moves: 60 }); assert.deepEqual(f.quickest, { a: 3, b: 2, moves: 5 }); assert.deepEqual(f.upset, { a: 3, b: 1, gap: 300 }); assert.equal(f.streak, undefined);
  const g = highlights(t, P(1, 2, 3), [H(1, 2, '1-0', 1, 41), H(1, 3, '1-0', 2, 41), H(2, 3, '1-0', 3, 41), H(1, 2, '1-0', 4, 41), H(3, 1, '1-0', 5, 41), H(2, 3, '1-0', 6, 41)]);
  assert.deepEqual(g.upset, { a: 3, b: 1, places: [3, 1] }); assert.deepEqual(g.streak, { a: 1, n: 3 }); assert.deepEqual(highlights(t, P(1, 2), []), {});
});
test('a finished tournament shows them with names', async () => {
  const all = await crowd(['ann', 'bob']), [ann, bob] = all, id = await ann.make({}); await bob.t(id, 'join'); await ann.t(id, 'start'); await play(id, ann, all, 'w');
  const t = await bob.t(id); assert.equal(t.status, 'done'); assert.equal(t.facts.longest.moves, 15); assert.deepEqual(new Set([t.facts.longest.a, t.facts.longest.b]), new Set(['ann', 'bob']));
});

test('a rematch: one for everybody, same rules, only once', async () => {
  const all = await crowd(['ann', 'bob', 'cat', 'eve']), [ann, bob, cat, eve] = all, id = await ann.make({ open: true, variant: 'koth' }); await bob.t(id, 'join'); await cat.t(id, 'join');
  assert.equal((await bob.post(`/api/tournaments/${id}/again`)).status, 409);   // not over yet
  await ann.t(id, 'start'); await play(id, ann.t && (await ann.t(id)).game ? ann : bob, all, 'w'); await ann.t(id, 'remove', { name: 'cat' }); await ann.post(`/api/tournaments/${id}/cancel`);   // over already when ann and bob had just played
  assert.equal((await bob.t(id)).status, 'done'); assert.equal((await bob.t(id)).again, undefined);
  assert.equal((await eve.post(`/api/tournaments/${id}/again`)).status, 403); assert.equal((await cat.post(`/api/tournaments/${id}/again`)).status, 403);
  sent = []; const r = await bob.t(id, 'again'); assert.equal(r.name, 'Friday Fights 2'); assert.equal(r.variant, 'koth'); assert.equal(r.open, true); assert.equal(r.status, 'new'); assert.equal(r.mine, true); assert.equal(r.joined, true); assert.match(r.id, /^[A-Z2-9]{8}$/);
  assert.deepEqual(sent.filter(m => m.msg.what === 'again').map(m => [m.to, m.msg.id, m.msg.by, m.msg.of]), [[[ann.id], r.id, 'bob', id]]);
  assert.deepEqual((await ann.t(id)).again, { id: r.id, by: 'bob', n: 1, status: 'new', me: false });
  const s = await ann.t(id, 'again'); assert.equal(s.id, r.id); assert.equal(s.joined, true); assert.equal(s.mine, false); assert.equal((await bob.t(id)).again.n, 2); assert.equal((await ann.t(id)).again.me, true);
  await bob.t(r.id, 'cancel'); assert.equal((await ann.t(id)).again, undefined); const q = await ann.t(id, 'again'); assert.notEqual(q.id, r.id); assert.equal(q.mine, true);   // that one was called off
});
test('a rematch of a puzzle race gets new puzzles', async () => {
  const [ann, bob] = await crowd(['ann', 'bob']), id = await ann.make(race()); await bob.t(id, 'join'); await ann.t(id, 'start'); now += 60 * SEC; await ann.t(id, 'solve', { marks: '11', last: 9000 }); await ann.t(id, 'cancel');
  const [x, y] = await Promise.all([ann.t(id, 'again'), bob.t(id, 'again')]); assert.equal(x.id, y.id); assert.equal(x.kind, 'puzzle'); assert.equal((await ann.t(x.id)).table.length, 2);
  const lists = lite.prepare('SELECT list FROM tour_puzzles').all(); assert.equal(lists.length, 2); assert.notEqual(lists[0].list, lists[1].list);
});
