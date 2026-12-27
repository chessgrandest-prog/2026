// Tests for the rules of Bughouse (public/js/bug-rules.js), its rooms and Puzzle Royale (accounts/party.js, accounts/party-hub.js).
// Run from the chess-website folder: node --test accounts/party.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as P from './party.js';

const B = globalThis.blBug, rnd = () => .5, T0 = 1e12, ann = { uid: 1, name: 'Ann' }, bob = { uid: 2, name: 'Bob' }, cat = { uid: 3, name: 'Cat' }, dan = { uid: 4, name: 'Dan' };
const RACE = readFileSync(new URL('../public/puzzles/race.txt', import.meta.url), 'utf8');
const count = (s, d) => { const l = B.legal(s); return d === 1 ? l.length : l.reduce((n, m) => n + count(B.make(s, m), d - 1), 0); };
const play = (s, ...l) => l.reduce((x, u) => { const m = B.find(x, u); assert.ok(m, u); return B.make(x, m); }, s);

test('normal chess rules: the known number of positions', () => {
  assert.equal(count(B.start(), 3), 8902);
  assert.equal(count(B.read('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 2), 2039);
  assert.equal(count(B.read('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 3), 9467);
  assert.equal(count(B.read('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 3), 2812);
});
test('drops: no pawns on the first and last row, and only what you have', () => {
  const s = B.start(); s.pk.w = 'pn'; assert.ok(B.find(s, 'P@e5')); assert.equal(B.find(s, 'N@f7'), null); assert.ok(B.find(s, 'N@f6')); assert.equal(B.find(s, 'Q@e5'), null);
  const e = B.read('4k3/8/8/8/8/8/8/4K3 w - - 0 1 p'); assert.equal(B.find(e, 'P@a8'), null); assert.equal(B.find(e, 'P@a1'), null); assert.ok(B.find(e, 'P@a7')); assert.equal(play(e, 'P@a7').pk.w, '');
});
test('a promoted piece that is captured goes back to being a pawn, wherever it went', () => {
  let s = play(B.read('3rk3/P7/8/8/8/8/8/4K3 w - - 0 1'), 'a7a8q'); assert.deepEqual(s.pm, [0]); s = play(B.read(B.text(s)), 'd8a8'); assert.equal(s.got, 'p'); assert.deepEqual(s.pm, []);
  assert.equal(play(B.read('3rk3/8/8/8/8/8/8/Q3K3 b - - 0 1'), 'd8a8', 'a1a8').got, 'r');
});
test('text and back: nothing gets lost', () => { const s = B.read('r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6 0 1 nnp q a8h1'); assert.equal(B.text(B.read(B.text(s))), B.text(s)); assert.ok(B.find(s, 'e5d6')); assert.ok(B.find(s, 'e1c1')); });
test('mate counts only when no piece could ever block it', () => {
  const far = B.read('4r1k1/8/8/8/8/8/3P1P2/3QKB2 w - - 0 1'); assert.equal(B.mated(far), false);
  const back = B.read('3R2k1/5ppp/8/8/8/8/8/6K1 b - - 0 1'); assert.equal(B.legal(back).length, 0); assert.ok(B.check(back)); assert.equal(B.mated(back), false);   // a drop on f8 or e8 would help
  assert.equal(B.mated(B.read('6k1/5pQp/6pP/8/8/8/8/6K1 b - - 0 1')), true);
  assert.equal(B.mated(B.read('6rk/5Npp/8/8/8/8/8/6K1 b - - 0 1')), true);   // smothered
  assert.equal(B.mated(B.read('k7/2Q5/1K6/8/8/8/8/8 b - - 0 1')), false);   // stalemate: you just wait
});
test('the bot finds mate, takes the queen, and always plays something legal', () => {
  assert.equal(B.think(B.read('6k1/5p1p/6pP/8/8/8/1Q6/6K1 w - - 0 1'), { depth: 2, ms: 2000 }), 'b2g7');
  assert.equal(B.think(B.read('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1'), { depth: 2, ms: 2000 }), 'e4d5');
  let s = B.start(); s.pk = { w: 'pnbrq', b: 'pnbrq' }; for (let i = 0; i < 30; i++) { const u = B.think(s, { depth: 2, ms: 25, noise: 60 }); if (!u) break; const m = B.find(s, u); assert.ok(m, u); s = B.make(s, m); }
  assert.equal(B.think(B.read('3R2k1/5ppp/8/8/8/8/8/6K1 b - - 0 1')), null);   // nothing to play yet
});

const four = (o = {}) => { const r = P.make('ABCDEF', 'bug', ann, { min: 3, ...o }, T0); for (const p of [bob, cat, dan]) P.enter(r, p, T0); return r; };
test('Bughouse: a capture on one board arrives on the other', () => {
  const r = four(); assert.deepEqual(r.seats.map(s => s.uid), [1, 2, 3, 4]); P.start(r, 1, null, T0, rnd); const t = T0 + P.LEAD;
  assert.throws(() => P.move(r, 1, 0, 'e2e4', T0 + 100), /Not yet/);
  P.move(r, 1, 0, 'e2e4', t + 1000); assert.throws(() => P.move(r, 1, 0, 'd2d4', t + 1100), /not your turn/); assert.throws(() => P.move(r, 1, 1, 'd7d5', t + 1100), /not your seat/); assert.throws(() => P.move(r, 2, 1, 'd7d4', t), /not possible/);
  P.move(r, 2, 1, 'd7d5', t + 3000); P.move(r, 1, 0, 'e4d5', t + 4000);
  assert.equal(B.read(r.g.st[1]).pk.b, 'p'); assert.equal(B.read(r.g.st[0]).pk.w, '');   // Cat, Black on the other board, gets it
  P.move(r, 4, 3, 'e2e4', t + 5000); P.move(r, 3, 2, 'P@e3', t + 6000); assert.equal(B.read(r.g.st[1]).pk.b, '');
  assert.equal(r.g.clk[0].w, 180000 - 1000 - 1000); assert.equal(r.g.clk[0].b, 180000 - 2000);
});
test('Bughouse: time runs out on either board, and the partner loses too', () => {
  const r = four({ min: 1 }); P.start(r, 1, null, T0, rnd); const t = T0 + P.LEAD; P.move(r, 1, 0, 'e2e4', t + 500); assert.equal(P.due(r), t + 60000);   // Dan is thinking
  assert.equal(P.tick(r, t + 59900, rnd), false); assert.equal(P.tick(r, t + 60000, rnd), true); assert.deepEqual([r.state, r.g.res.team, r.g.res.why, r.g.res.board], ['over', 0, 'time', 1]);
  assert.throws(() => P.move(r, 2, 1, 'e7e5', t + 60001), /over/);
  P.lobby(r, 2, { do: 'again' }, t + 61000, rnd); assert.equal(r.state, 'lobby'); assert.deepEqual(r.seats.map(s => s.uid), [2, 1, 4, 3]);   // same teams, colors swapped
  assert.equal(P.colorOf(r.seats.findIndex(s => s.uid === 1)), 'b'); assert.equal(P.partnerOf(r.seats.findIndex(s => s.uid === 1)), r.seats.findIndex(s => s.uid === 3));
});
test('Bughouse: mate ends it at once', () => {
  const r = four(); P.start(r, 1, null, T0, rnd); let t = T0 + P.LEAD; for (const [u, s, m] of [[1, 0, 'f2f3'], [2, 1, 'e7e5'], [1, 0, 'g2g4'], [2, 1, 'd8h4']]) P.move(r, u, s, m, t += 100);
  assert.equal(r.state, 'play', 'a pawn on f2 or g3 could still block'); const q = B.read('rnb1kbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPq2P/RNBQKBNR w KQkq - 0 1'); assert.ok(!B.mated(q));
  r.g.st[0] = '6k1/5p1p/6pP/8/8/8/1Q6/6K1 w - - 0 1 - - -'; P.move(r, 1, 0, 'b2g7', t += 100); assert.deepEqual([r.state, r.g.res.team, r.g.res.why], ['over', 0, 'mate']);
});
test('Bughouse: bots fill empty seats, one page moves them, and one takes over for somebody who leaves', () => {
  const r = P.make('ABCDEF', 'bug', ann, { min: 5 }, T0); P.lobby(r, 1, { do: 'bot', seat: 1, bot: 'granny' }, T0, rnd); P.lobby(r, 1, { do: 'sit', seat: 1 }, T0, rnd); assert.deepEqual(r.seats.slice(0, 2), [{ bot: 'granny' }, { uid: 1 }]); P.lobby(r, 1, { do: 'sit', seat: 0 }, T0, rnd);
  P.enter(r, bob, T0); assert.throws(() => P.lobby(r, 2, { do: 'bot', seat: 3 }, T0, rnd), /Only whoever/); assert.throws(() => P.start(r, 2, null, T0, rnd), /Only whoever/);
  P.start(r, 1, null, T0, rnd); assert.equal(r.seats.filter(s => s.bot).length, 2); assert.equal(P.driver(r), 1); let t = T0 + P.LEAD;
  const mine = r.seats.findIndex(s => s.uid === 1), theirs = r.seats.findIndex(s => s.uid === 2), bot = r.seats.findIndex(s => s.bot && P.colorOf(r.seats.indexOf(s)) === 'w'); assert.ok(P.view(r, 1, t).drive.length === 2); assert.equal(P.view(r, 2, t).drive, undefined);
  if (bot >= 0) { assert.throws(() => P.move(r, 2, bot, 'e2e4', t), /not your seat/); P.move(r, 1, bot, 'e2e4', t); }
  P.away(r, 1, t); assert.equal(P.driver(r), 2); assert.equal(P.tick(r, t + P.SUB_AFTER - 1, rnd), false); assert.equal(P.tick(r, t + P.SUB_AFTER, rnd), true); assert.ok(r.seats[mine].sub); assert.equal(P.view(r, 2, t).drive.length, 3);
  P.enter(r, ann, t + 30000); assert.equal(r.seats[mine].sub, undefined); assert.equal(P.driver(r), Math.min(...[1, 2]));
  P.leave(r, 2, t + 31000, rnd); assert.ok(r.seats[theirs].bot); assert.equal(r.state, 'play');
  P.resign(r, 1, t + 32000); assert.equal(r.g.res.team, 1 - P.teamOf(mine));
});
test('Bughouse: a bot listens to its partner', () => {
  const r = P.make('ABCDEF', 'bug', ann, {}, T0); P.start(r, 1, null, T0, rnd); assert.deepEqual(P.say(r, 1, 1, T0), { from: 0, to: 0 }); assert.equal(r.seats[2].want, 'n'); P.say(r, 1, 5, T0); assert.ok(r.seats[2].wait > T0); P.say(r, 1, 6, T0); assert.equal(r.seats[2].wait, undefined); assert.throws(() => P.say(r, 1, 99, T0));
});

const royale = (n, bots = 0) => { const r = P.make('ROYALE', 'royale', { uid: 1, name: 'P1' }, {}, T0); for (let i = 2; i <= n; i++) P.enter(r, { uid: i, name: 'P' + i }, T0); for (let i = 0; i < bots; i++) P.lobby(r, 1, { do: 'bot' }, T0, Math.random); return r; };
const solve = (r, uid, t) => { const m = r.g.puz.moves; for (let i = 1; i < m.length; i += 2) assert.equal(P.tryMove(r, uid, r.g.round, m[i], t, rnd), true); };
const list = P.choose(RACE, Math.random);
test('Royale: the puzzles rise, never repeat, and are all playable', () => {
  assert.equal(list.length, P.PUZZLES); assert.equal(new Set(list.map(p => p.id)).size, list.length); assert.ok(list[0].rating < 700 && list.at(-1).rating > 2200);
  for (const l of RACE.split('\n').filter(Boolean)) { const [, fen, mv] = l.split('|'); let s = B.read(fen); for (const u of mv.split(' ')) { const m = B.find(s, u); assert.ok(m, l); s = B.make(s, m); } }
});
test('Royale: the last one to solve is out, round after round, until one is left', () => {
  const r = royale(4); P.start(r, 1, list, T0, rnd); let t = r.g.until; assert.equal(P.view(r, 1, T0).g.puz, undefined);   // nobody sees it early
  P.tick(r, t, rnd); assert.equal(r.g.stage, 'solve'); const v = P.view(r, 2, t).g.puz; assert.equal(v.line.length, 1); assert.equal(v.id, undefined);
  solve(r, 3, t += 5000); solve(r, 1, t += 1000); assert.equal(r.g.stage, 'solve'); solve(r, 4, t += 1000);
  assert.equal(r.g.stage, 'told'); assert.deepEqual(r.g.out, [{ id: 2, round: 1, why: 'slow', place: 4 }]); assert.equal(P.view(r, 1, t).g.puz.line.length, r.g.puz.moves.length);
  P.tick(r, t = r.g.until, rnd); assert.equal(r.g.round, 2); P.tick(r, t = r.g.until, rnd); assert.equal(P.tryMove(r, 2, 2, r.g.puz.moves[1], t, rnd), false);   // out is out
  solve(r, 4, t += 5000); P.tick(r, t = r.g.until, rnd); assert.deepEqual(r.g.alive, [4]); assert.deepEqual(r.g.out.slice(0, 2).map(x => [x.id, x.why, x.place]).sort(), [[1, 'time', 2], [3, 'time', 2]]);
  P.tick(r, r.g.until, rnd); assert.equal(r.state, 'over');
});
test('Royale: a mistake costs four seconds, any mate will do, and three dead rounds end it', () => {
  const r = royale(3); P.start(r, 1, [{ id: 'x', fen: 'k7/8/1K6/8/8/8/2Q4p/8 b - - 0 1', moves: ['h2h1q', 'c2c8'], rating: 600 }], T0, rnd); let t = r.g.until; P.tick(r, t, rnd);
  assert.equal(P.tryMove(r, 1, 1, 'c2c3', t, rnd), true); assert.equal(r.g.miss[1], 1); assert.equal(P.tryMove(r, 1, 1, 'c2c8', t + 1000, rnd), false); assert.equal(P.tryMove(r, 1, 1, 'c2h7', t + P.MISS, rnd), true); assert.equal(r.g.solved[1], undefined);
  assert.throws(() => P.tryMove(r, 2, 1, 'c2h8', t, rnd), /not possible/); assert.equal(P.tryMove(r, 2, 1, 'c2c8', t + 9000, rnd), true); assert.ok(r.g.solved[2]);
  const d = royale(2); P.start(d, 1, list, T0, rnd); for (let i = 0; i < 9; i++) P.tick(d, d.g.until || Infinity, rnd); assert.equal(d.state, 'over'); assert.deepEqual(d.g.alive, [1, 2]); assert.equal(d.g.round, P.DULL);
});
test('Royale: leaving counts as out, bots play along and finish by themselves', () => {
  const r = royale(2); P.start(r, 1, list, T0, rnd); P.leave(r, 1, T0 + 100, rnd); assert.equal(r.state, 'over'); assert.deepEqual(r.g.alive, [2]); assert.equal(r.host, 2);
  for (let k = 0; k < 40; k++) { const b = royale(1, 9); assert.equal(b.bots.length, 9); assert.equal(new Set(b.bots).size, 9); P.start(b, 1, list, T0, Math.random); let n = 0, t = T0; while (b.state === 'play' && n++ < 400) { const d = P.due(b); assert.ok(d >= t, 'time only goes forward'); t = d; P.tick(b, t, Math.random); } assert.equal(b.state, 'over'); assert.ok(b.g.alive.length >= 1); assert.equal(b.g.alive.length + b.g.out.length, 10); }
  const full = royale(10); assert.throws(() => P.enter(full, { uid: 99, name: 'X' }, T0), /full/); const swap = royale(9, 1); P.enter(swap, { uid: 99, name: 'X' }, T0); assert.equal(swap.bots.length, 0);
});
test('a room nobody is in goes away, and waiting never becomes a busy loop', () => {
  for (const kind of ['bug', 'royale']) for (const playing of [false, true]) {
    const r = P.make('ABCDEF', kind, ann, {}, T0); P.enter(r, bob, T0); if (playing) P.start(r, 1, list, T0, rnd); P.away(r, 1, T0 + 10); let t = T0 + 10, n = 0; for (; n < 60 && r.state !== 'over'; n++) { const d = P.due(r); P.tick(r, d, rnd); assert.ok(P.due(r) > t || r.state === 'over'); t = Math.max(t, d); if (t > T0 + 9e5) break; }
    assert.ok(n < 60); for (const p of r.people) P.away(r, p.uid, t); assert.equal(P.dead(r, t + 1000), false); assert.equal(P.dead(r, t + P.EMPTY), true);
  }
});

// ----- the messages -----
registerHooks({ resolve: (s, c, next) => s === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }', shortCircuit: true } : next(s, c) });
globalThis.WebSocketRequestResponsePair = class {};
const { Hub } = await import('./hub.js');
function world({ blocks = [], friends = [] } = {}) {
  const socks = [], store = new Map(); let alarm = null;
  const db = { prepare: sql => ({ bind: (...x) => ({ first: async () => null, run: async () => ({ meta: { changes: 1 } }), all: async () => ({ results: /FROM friends/.test(sql) ? friends.filter(f => f[0] === x[0]).map(f => ({ friend_id: f[1] })) : /FROM blocks/.test(sql) ? blocks.filter(b => b.includes(x[0])).map(b => ({ user_id: b[0], blocked_id: b[1] })) : [] }) }) }) };
  const storage = { get: async k => structuredClone(store.get(k)), put: async (k, v) => { store.set(k, structuredClone(v)); }, delete: async k => { for (const x of [].concat(k)) store.delete(x); }, list: async ({ prefix }) => new Map([...store].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)])), getAlarm: async () => alarm, setAlarm: async t => { alarm = t; } };
  const env = { chess_accounts: db, ASSETS: { fetch: async () => new Response(RACE) } }, w = { store, alarm: () => alarm, hub: null, sleep() { w.hub = new Hub({ getWebSockets: () => socks, storage, setWebSocketAutoResponse() {} }, env); } }; w.sleep();
  w.join = (uid, name, o = {}) => {
    let a = { uid, name, share: true, hide: false, status: 'online', at: 1, live: false, watching: null, ...o }; const got = [];
    const ws = { readyState: 1, serializeAttachment: v => { a = structuredClone(v); }, deserializeAttachment: () => structuredClone(a), send: m => got.push(JSON.parse(m)), close() {} }; socks.push(ws);
    return { say: m => w.hub.webSocketMessage(ws, JSON.stringify({ t: 'party', ...m })), got, last: ev => got.filter(m => m.t === 'party' && m.ev === ev).at(-1), a: () => a, leave: () => { socks.splice(socks.indexOf(ws), 1); return w.hub.webSocketClose(ws, 1000); } };
  };
  return w;
}
test('a whole evening over the live connection, with the hub falling asleep in between', async () => {
  const w = world({ friends: [[1, 2], [2, 1]] }), a = w.join(1, 'Ann'), b = w.join(2, 'Bob'), c = w.join(3, 'Cat');
  await a.say({ do: 'make', kind: 'bug', open: true, min: 5 }); const id = a.last('room').room.id; assert.match(id, /^[A-Z2-9]{6}$/);
  await a.say({ do: 'invite', name: 'bob' }); assert.equal(b.last('invite').id, id); await a.say({ do: 'invite', name: 'Cat' }); assert.equal(a.last('told').there, false); assert.equal(c.last('invite'), undefined);
  await c.say({ do: 'list', kind: 'bug' }); assert.deepEqual(c.last('list').list.map(r => [r.id, r.by, r.n]), [[id, 'Ann', 1]]); await c.say({ do: 'list', kind: 'royale' }); assert.equal(c.last('list').list.length, 0);
  await b.say({ do: 'join', id: id.toLowerCase() }); assert.equal(a.last('room').room.people.length, 2); w.sleep();
  await b.say({ do: 'start' }); assert.match(b.last('no').msg, /Only whoever/); await a.say({ do: 'start' }); assert.equal(b.last('room').room.state, 'play'); assert.ok(w.alarm() > Date.now()); w.sleep();
  await a.say({ do: 'move', seat: 0, move: 'e2e4' }); assert.equal(a.last('no').msg, 'Not yet.');
  await b.leave(); assert.equal(a.last('room').room.people[1].away, true); await a.leave(); assert.equal(w.store.size, 1);
  const again = w.join(1, 'Ann'); await again.say({ do: 'join', id }); assert.equal(again.last('room').room.seat, 0); await again.say({ do: 'leave' }); assert.equal(again.last('left').ev, 'left');
});
test('blocked players cannot find each other, a thrown out player stays out, and one player is in one room', async () => {
  const w = world({ blocks: [[1, 3]] }), a = w.join(1, 'Ann'), b = w.join(2, 'Bob'), c = w.join(3, 'Cat'); await a.say({ do: 'make', kind: 'royale', open: true }); const id = a.last('room').room.id;
  await c.say({ do: 'list', kind: 'royale' }); assert.equal(c.last('list').list.length, 0); await c.say({ do: 'join', id }); assert.equal(c.last('none').id, id);
  await b.say({ do: 'join', id }); await a.say({ do: 'kick', uid: 2 }); assert.equal(b.last('left').kicked, true); assert.equal(b.a().party, undefined); await b.say({ do: 'join', id }); assert.equal(b.last('none').id, id);
  await a.say({ do: 'bot' }); await a.say({ do: 'start' }); assert.equal(a.last('room').room.state, 'play'); assert.equal(a.last('room').room.g.puz, undefined); assert.ok(!JSON.stringify(a.got).includes('"plan"') && !JSON.stringify(a.got).includes('"list":[{"id"'));
  await a.say({ do: 'make', kind: 'bug' }); assert.equal([...w.store.keys()].filter(k => k.startsWith('p:')).length, 1); assert.equal(a.last('room').room.kind, 'bug');
});

test('XP: people beat bots, short games and leavers get nothing, and a bad board with a good partner is Carried', () => {
  const r = P.make('AAAAAA', 'bug', ann, {}, T0); P.enter(r, bob, T0); P.start(r, 1, null, T0, rnd); r.state = 'over'; r.g.n = [12, 9]; r.g.res = { team: 0, why: 'mate', board: 1, at: T0 };
  assert.deepEqual(P.rewards(r), [{ uid: 1, xp: 30, ids: [], blood: false }, { uid: 2, xp: 15, ids: [], blood: false }]);
  r.g.st[0] = '4k3/8/8/8/8/8/8/Q3K3 b - - 0 1 - - -'; assert.deepEqual(P.rewards(r)[0].ids, []); r.g.st[0] = '4k2q/8/8/8/8/8/8/4K3 b - - 0 1 - - -'; assert.deepEqual(P.rewards(r)[0].ids, ['bugcarry']);
  r.seats[2] = { uid: 3 }; r.people.push({ ...cat, away: 0 }); assert.deepEqual(P.rewards(r)[0].ids, ['bugteam', 'bugcarry']); assert.equal(P.rewards(r).length, 2);   // Cat's board was too short
  r.seats[1] = { bot: 'pip' }; assert.equal(P.rewards(r)[0].xp, 15); r.g.n = [9, 9]; assert.deepEqual(P.rewards(r), []);
});
test('tomatoes: only from the fallen, only at survivors, not too fast and not too many', () => {
  const r = P.make('BBBBBB', 'royale', ann, {}, T0); P.enter(r, bob, T0); P.enter(r, cat, T0); r.state = 'play'; r.g = { alive: [1, 2], out: [{ id: 3, round: 1, place: 3, why: 'slow' }], all: [1, 2, 3].map(id => ({ id })), size: 3 };
  assert.equal(P.toss(r, 1, 2, T0), 0); assert.equal(P.toss(r, 3, 9, T0), 0); assert.equal(P.toss(r, 3, 1, T0), 1); assert.equal(P.toss(r, 3, 1, T0 + 100), 0);
  for (let i = 1; i < 25; i++) P.toss(r, 3, 2, T0 + i * 1000); assert.equal(r.g.threw[3].n, 20);
  r.state = 'over'; r.g.alive = [1]; r.g.out.unshift({ id: 2, round: 2, place: 2, why: 'left' }); r.g.count = { 1: 3 };
  assert.deepEqual(P.rewards(r), [{ uid: 1, xp: 30, ids: [], blood: false }, { uid: 3, xp: 0, ids: [], blood: true }]);
  r.g.size = 6; assert.deepEqual(P.rewards(r)[0].ids, ['rywin']);
});
