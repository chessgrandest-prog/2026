// Tests for take-your-time games, odds and armies.
// Run from the chess-website folder: node --test accounts/slow.test.mjs
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import vm from 'node:vm';
import { handleApi } from './accounts.js';
import * as R from './chess-rules.js';
import '../public/js/deal-rules.js';

const D = globalThis.blDealRules, DAY = 864e5, real = Date.now;
const BASE = ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql', 'progress.sql', 'admin.sql', 'recovery.sql', 'lookup.sql', 'logins.sql', 'tournaments.sql', 'sturdy.sql', 'weekly.sql', 'puzzle-tournaments.sql'];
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
  const HUB = { idFromName: () => 1, get: () => ({ fetch: async (url, o) => { const b = JSON.parse(o.body); if (url.endsWith('/seen')) return Response.json([]); if (b.msg) sent.push(b); return Response.json({}); } }) };
  env = { DB: { prepare, batch: list => Promise.all(list.map(s => s.run())) }, HUB };
}
beforeEach(() => start([...BASE, 'slow.sql']));
afterEach(() => { Date.now = real; });

async function player(name) {
  let cookie = '';
  const call = async (method, path, data) => {
    const r = await handleApi(new Request('https://test.local' + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: data ? JSON.stringify(data) : undefined }), env);
    for (const line of r.headers.getSetCookie()) if (line.startsWith('cf_session=')) cookie = line.split(';')[0];
    return { status: r.status, body: await r.json() };
  };
  const p = { name, get: x => call('GET', x), post: (x, b = {}) => call('POST', x, b) };
  p.id = (await p.post('/api/register', { username: name, password: 'password-' + name })).body.id;
  p.list = async () => (await p.get('/api/slow')).body;
  p.ask = async (to, o) => p.post('/api/slow', { to: to.name, days: 1, side: 'w', ...o });
  p.go = (id, what, b) => p.post(`/api/slow/${id}/${what}`, b);
  p.move = async (id, m) => { const g = (await p.get('/api/slow/' + id)).body.game; return p.go(id, 'move', { ply: g.ply, move: m }); };
  return p;
}
async function friends() {
  const a = await player('anna'), b = await player('bert');
  for (const [x, y] of [[a, b], [b, a]]) lite.prepare('INSERT INTO friends (user_id, friend_id, created) VALUES (?, ?, 1)').run(x.id, y.id);
  return [a, b];
}
async function game(a, b, o, answer) { const r = await a.ask(b, o); assert.equal(r.status, 200, JSON.stringify(r.body)); const s = await b.go(r.body.id, 'accept', answer); assert.equal(s.status, 200, JSON.stringify(s.body)); return r.body.id; }
async function play(id, white, black, moves) { let r, w = true; for (const m of moves.split(' ')) { r = await (w ? white : black).move(id, m); assert.equal(r.status, 200, m + ' ' + JSON.stringify(r.body)); w = !w; } return r.body.game; }
const rows = q => lite.prepare(q).all();

test('the server and the site play by the same rules', () => {
  const ctx = vm.createContext({}), src = readFileSync(new URL('../public/js/core/engine.js', import.meta.url), 'utf8');
  vm.runInContext(src.slice(0, src.indexOf('// ----- search -----')) + '\nvar makeMove = makeMove0, inCheck = inCheck0, genLegal = genLegal0; globalThis.E = { fromFen, makeMove: makeMove0, genLegal: genLegal0, toSAN: toSAN0, inCheck: inCheck0, uci: uci0, insufficient };', ctx);
  let seed = 7; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 40; n++) {
    const fen = n % 2 ? D.armies(D.random(60, rand), D.random(39, rand), R.mates) : D.odds(Object.keys(D.GIVE)[n % 7], n % 4 ? 'w' : 'b');
    let a = R.fromFen(fen), b = ctx.E.fromFen(fen);
    for (let i = 0; i < 120; i++) {
      const l = R.genLegal(a), k = ctx.E.genLegal(b); assert.equal(l.map(R.uci).join(), Array.from(k, ctx.E.uci).join()); assert.equal(R.inCheck(a), ctx.E.inCheck(b)); assert.equal(R.insufficient(a.b), ctx.E.insufficient(b.b));
      if (!l.length) break;
      const j = Math.floor(rand() * l.length); assert.equal(R.toSAN(a, l[j], l), ctx.E.toSAN(b, k[j], k));
      a = R.makeMove(a, l[j]); b = ctx.E.makeMove(b, k[j]); assert.equal(R.toFen(a), R.toFen(R.fromFen(R.toFen(a)))); assert.deepEqual([...b.b], a.b);
    }
  }
});

test('armies: what is allowed, and nobody begins in check', () => {
  assert.equal(D.problem(D.NORMAL, 39), ''); assert.notEqual(D.problem(D.NORMAL, 20), '');
  for (const [a, why] of [['', 'no army'], [D.NORMAL.replace('K', 'Q'), 'no king'], [D.NORMAL.replace('Q', 'K'), 'two kings'], ['P...K......PPP..........', 'pawn at the back'], ['....K......PPP..Q.......', 'queen on row 3'], ['....K......P.P..........', 'king in the open'], ['PPPPPPPPPPPPPPPPPPPPPPPP', 'all pawns'], ['....K...PPPPPPPPPPPPPPPP', 'too many']])
    assert.notEqual(D.problem(a, 60), '', why);
  for (const pts of D.POINTS) for (let i = 0; i < 300; i++) {
    const w = D.random(pts), b = D.random(pts), f = D.armies(w, b, R.mates), s = R.fromFen(f);
    assert.equal(D.problem(w, pts), '', w); assert.ok(!R.inCheck(s) && !R.inCheck({ ...s, turn: s.turn === 'w' ? 'b' : 'w' }), f); assert.ok(R.genLegal(s).length, f);
  }
});

test('a whole game: asking, playing, mate, history', async () => {
  const [a, b] = await friends();
  const id = (await a.ask(b, { days: 3 })).body.id;
  assert.deepEqual([sent[0].to, sent[0].msg.what, sent[0].msg.from], [[b.id], 'ask', 'anna']);
  let l = (await b.list()).games[0]; assert.deepEqual([l.status, l.mine, l.color, l.opp, l.days], ['asked', false, 'b', 'anna', 3]);
  assert.equal((await a.go(id, 'accept')).status, 409, 'you cannot accept your own challenge');
  assert.equal((await b.go(id, 'accept')).body.game.turn, false);
  assert.equal((await b.move(id, 'e7e5')).status, 409); assert.equal((await a.move(id, 'e2e5')).status, 400);
  await a.move(id, 'f2f3'); assert.equal((await a.move(id, 'e2e4')).status, 409);
  l = (await b.list()).games[0]; assert.equal(l.turn, true); assert.equal(l.deadline, now + 3 * DAY); assert.equal(l.last, 'f2f3');
  assert.equal((await b.go(id, 'move', { ply: 0, move: 'e7e5' })).status, 409, 'a page that is behind');
  await b.move(id, 'e7e5'); await a.move(id, 'g2g4');
  const end = (await b.move(id, 'd8h4')).body.game;
  assert.deepEqual([end.status, end.res, end.how, end.sans], ['done', '0-1', 'mate', 'f3 e5 g4 Qh4#']); assert.equal(sent.at(-1).msg.what, 'end');
  assert.equal((await a.move(id, 'a2a3')).status, 409); assert.equal((await a.list()).games.length, 0); assert.equal((await a.list()).done[0].how, 'mate');
  const g = (await a.get('/api/games')).body.games[0]; assert.deepEqual([g.cls, g.outcome, g.rated, g.plies], ['v_slow', 'loss', false, 4]);
  assert.match((await a.get('/api/games/slow' + id)).body.pgn, /1\. f3 e5 2\. g4 Qh4# 0-1$/);
  assert.equal(rows('SELECT * FROM ratings').length, 0);
});

test('only friends, only the two players, and not too many at once', async () => {
  const [a, b] = await friends(), c = await player('carl');
  assert.equal((await a.ask(c)).status, 404); assert.equal((await a.ask(a)).status, 404);
  for (const o of [{ days: 4 }, { game: 'odds', give: 'none' }, { game: 'odds', give: 'constructor' }, { game: 'army', points: 38, army: D.NORMAL }, { game: 'army', points: 39, army: 'K' }]) assert.equal((await a.ask(b, o)).status, 400, JSON.stringify(o));
  const id = await game(a, b);
  assert.equal((await c.get('/api/slow/' + id)).status, 404); assert.equal((await c.go(id, 'resign')).status, 404); assert.equal((await c.list()).games.length, 0);
  for (let i = 0; i < 3; i++) assert.equal((await a.ask(b)).status, 200);
  assert.equal((await a.ask(b)).status, 409);
  const l = (await b.list()).games.filter(g => g.status === 'asked'); await b.go(l[0].id, 'decline'); await a.go(l[1].id, 'withdraw');
  assert.equal((await b.go(l[1].id, 'accept')).status, 409); assert.equal((await a.list()).games.length, 2);
  now += 15 * DAY; assert.equal((await b.go(l[2].id, 'accept')).status, 409); assert.equal((await a.list()).games.length, 0);
});

test('time runs out', async () => {
  const [a, b] = await friends(), one = await game(a, b), two = await game(a, b);
  await play(two, a, b, 'e2e4 e7e5 g1f3'); now += DAY + 1;
  assert.equal((await b.move(two, 'b8c6')).status, 409);
  const l = await a.list(); assert.equal(l.games.length, 0); assert.deepEqual([l.done.length, l.done[0].id, l.done[0].res, l.done[0].how], [1, two, '1-0', 'time']);
  assert.equal(rows('SELECT status FROM slow_games WHERE id = \'' + one + '\'')[0].status, 'off', 'nobody moved, so nobody lost');
  assert.equal(rows('SELECT * FROM games').length, 1);
});

test('resigning, draws, repetition', async () => {
  const [a, b] = await friends(); let id = await game(a, b);
  await a.go(id, 'draw'); assert.equal((await a.get('/api/slow/' + id)).body.game.draw, undefined, 'not before both have moved');
  await play(id, a, b, 'e2e4 e7e5'); await a.go(id, 'draw'); assert.equal((await b.get('/api/slow/' + id)).body.game.draw, 'theirs');
  await a.move(id, 'g1f3'); assert.equal((await b.list()).games[0].draw, 'theirs', 'your own move keeps the offer');
  await b.move(id, 'b8c6'); assert.equal((await b.list()).games[0].draw, undefined, 'moving on says no');
  await b.go(id, 'draw'); const d = (await a.go(id, 'draw')).body.game; assert.deepEqual([d.res, d.how], ['1/2-1/2', 'agreed']);
  id = await game(a, b); assert.equal((await b.go(id, 'resign')).body.game.status, 'off'); assert.equal(rows('SELECT * FROM games').length, 1);
  id = await game(a, b); await play(id, a, b, 'e2e4 e7e5'); assert.equal((await a.go(id, 'resign')).body.game.res, '0-1');
  id = await game(a, b); assert.equal((await play(id, a, b, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')).how, 'repetition');
  id = await game(a, b); const s = await play(id, a, b, 'e2e4 a7a6 e4e5 d7d5 e5d6 b7b5 g1f3 b5b4 f1c4 b4b3 e1g1 b3a2 d6c7 a2b1q c7d8n');
  assert.equal(s.fen, 'rnbNkbnr/4pppp/p7/8/2B5/5N2/1PPP1PPP/RqBQ1RK1 b kq - 0 8');
});

test('odds follow the player, and armies stay secret', async () => {
  const [a, b] = await friends();
  let id = await game(a, b, { game: 'odds', give: 'queen', side: 'b' }), g = (await b.get('/api/slow/' + id)).body.game;
  assert.deepEqual([g.color, g.helped, g.start.split(' ')[0]], ['w', true, 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR']);
  id = await game(a, b, { game: 'odds', give: 'rook', side: 'b', help: 'me' }); assert.match((await b.get('/api/slow/' + id)).body.game.start, /1NBQKBNR w Kkq/);
  const mine = 'QQQ.K......PPP..........';
  id = (await a.ask(b, { game: 'army', points: 39, army: mine })).body.id;
  for (const x of [await b.get('/api/slow/' + id), await b.get('/api/slow')]) assert.ok(!JSON.stringify(x.body).includes('QQQ'), 'the army is a secret');
  assert.equal((await b.go(id, 'accept')).status, 400); assert.equal((await b.go(id, 'accept', { army: D.NORMAL.replace('N', 'Q') })).status, 400);
  g = (await b.go(id, 'accept', { army: D.NORMAL })).body.game; assert.equal(g.start.split(' ')[0], 'rnbqkbnr/pppppppp/8/8/8/8/3PPP2/QQQ1K3'); assert.equal(g.points, 39);
  await play(id, ...(g.turn ? [b, a] : [a, b]), 'd2d3 d7d6'); await a.go(id, 'resign'); assert.match(rows("SELECT pgn FROM games")[0].pgn, /\[FEN "rnbqkbnr/);
});

test('live odds and army games are never rated, and nobody can fake a slow game', async () => {
  const [a, b] = await friends();
  for (const variant of ['odds', 'army']) {
    const gid = 'live-' + variant, r = (p, o, color) => p.post('/api/games/report', { gid, kind: 'chess', color, opp: o.name, variant, tc: { min: 5, inc: 0 }, result: '1-0', plies: 40, pgn: 'x' });
    assert.equal((await r(a, b, 'w')).status, 200); assert.deepEqual([(await r(b, a, 'b')).body.status, (await b.get('/api/games')).body.games[0].rated], ['final', false]);
  }
  assert.equal(rows('SELECT * FROM ratings').length, 0); assert.equal((await a.get('/api/leaderboard?type=rating&cls=v_odds')).status, 400);
  for (const x of ['report', 'beat']) assert.equal((await a.post('/api/games/' + x, { gid: 'slowabcdefghjk', color: 'w', opp: 'bert', result: '1-0' })).status, 400);
});

test('deleting an account, and a database without the new table', async () => {
  const [a, b] = await friends(), id = await game(a, b); await play(id, a, b, 'e2e4 e7e5'); await b.ask(a);
  assert.equal((await a.post('/api/delete-account')).status, 200);
  const l = await b.list(); assert.equal(l.games.length, 0); assert.deepEqual([l.done[0].opp, l.done[0].res, l.done[0].how], ['Deleted player', '0-1', 'gone']);
  start(BASE); const [c] = await friends(); assert.equal((await c.get('/api/slow')).status, 503); assert.equal((await c.post('/api/delete-account')).status, 200);
});
