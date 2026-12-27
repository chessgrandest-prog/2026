// Tests for tournaments made by players.
// Run from the chess-website folder: node --test accounts/tournaments.test.mjs
// Everything runs against a throwaway database in memory, with a clock that the test moves by hand.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from './accounts.js';
import { schedule, standings, pairArena } from './tour-rules.js';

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
  env = { DB: { prepare, batch }, HUB };
}
beforeEach(() => start([...BEFORE, 'tournaments.sql']));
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
