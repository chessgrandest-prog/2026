// Tests for watching tournament games and for what the crowd throws (accounts/hub.js).
// Run from the chess-website folder: node --test accounts/hub.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, next) => s === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }', shortCircuit: true } : next(s, c) });
globalThis.WebSocketRequestResponsePair = class {};
const { Hub } = await import('./hub.js');

const TOUR = 'ABCD2345', GID = 'tour' + TOUR + 'abcdefghjk', START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
function hub({ blocks = [], friends = [] } = {}) {
  const socks = [], store = new Map();
  const db = { prepare: sql => ({ bind: (...x) => ({
    first: async () => /FROM blocks/.test(sql) ? blocks.some(([p, q]) => p === x[0] && x.slice(1).includes(q) || q === x[0] && x.slice(1).includes(p)) ? { x: 1 } : null : null,
    all: async () => ({ results: /FROM friends/.test(sql) ? friends.filter(f => f[0] === x[0]).map(f => ({ friend_id: f[1] })) : [] }), run: async () => ({ meta: { changes: 1 } }) }) }) };
  const storage = { get: async k => structuredClone(store.get(k)), put: async (k, v) => { store.set(k, structuredClone(v)); }, delete: async k => { for (const x of [].concat(k)) store.delete(x); } };
  const h = new Hub({ getWebSockets: () => socks, storage, setWebSocketAutoResponse() {} }, { chess_accounts: db });
  const join = (uid, name, o = {}) => {
    let a = { uid, name, quiet: false, share: true, hide: false, status: 'online', at: 1, live: false, watching: null, ...o }; const got = [];
    const ws = { readyState: 1, serializeAttachment: v => { a = structuredClone(v); }, deserializeAttachment: () => structuredClone(a), send: m => got.push(JSON.parse(m)), close() {} };
    socks.push(ws);
    return { ws, say: m => h.webSocketMessage(ws, JSON.stringify(m)), took: t => { const l = got.filter(m => m.t === t); got.length = 0; return l; }, a: () => a, leave: () => { socks.splice(socks.indexOf(ws), 1); return h.webSocketClose(ws, 1000); } };
  };
  return { h, join, store };
}
const beat = gid => ({ beat: { gid, seat: null, at: Date.now(), saved: Date.now(), plies: 4 } });
const game = (o = {}) => ({ t: 'game', game: { id: '7', start: '', ucis: ['e2e4', 'e7e5'], fen: START, clk: { w: 9000, b: 8000, side: 'w' }, white: 'Ann', black: 'Bob', mode: 'net', over: false, res: '', ...o } });
async function room(o) { const r = hub(o), ann = r.join(1, 'Ann', beat(GID)), bob = r.join(2, 'Bob', beat(GID)), eve = r.join(3, 'Eve'); await ann.say(game()); await bob.say(game({ id: '4' })); for (const p of [ann, bob, eve]) p.took(''); return { ...r, ann, bob, eve }; }
const watch = { t: 'tour_watch', id: TOUR, order: ['Ann'] };

test('a stranger can watch a tournament game, move by move', async () => {
  const { ann, eve } = await room(); await eve.say(watch);
  let [m] = eve.took('game'); assert.equal(m.tour, TOUR); assert.equal(m.game.ucis.length, 2); assert.equal(m.game.fen, START); assert.equal(m.more, false);
  await ann.say(game({ ucis: ['e2e4', 'e7e5', 'g1f3'] })); [m] = eve.took('game'); assert.equal(m.game.ucis.length, 3); assert.equal(m.tour, TOUR);
});
test('both players must allow it, from the start and later', async () => {
  for (const no of [{ share: false }, { hide: true }]) {
    const r = await room(); await r.eve.say(watch); assert.equal(r.eve.took('game').length, 1);
    await r.bob.say({ t: 'hello', hide: !!no.hide, share: no.share !== false });   // Bob changes his mind. Eve sees Ann's side of the game
    assert.equal(r.eve.took('game_gone').length, 1); await r.ann.say(game({ ucis: ['e2e4', 'e7e5', 'g1f3'] })); assert.equal(r.eve.took('game').length, 0);
    await r.eve.say(watch); const [m] = r.eve.took('tour_none'); assert.equal(m.closed, true);
  }
});
test('what a player does after the tournament game stays private', async () => {
  const { ann, eve } = await room(); await eve.say(watch); eve.took('');
  await ann.say(game({ id: '8', mode: 'cpu', black: 'Norm' })); assert.deepEqual(eve.took('game'), []); assert.equal(eve.a().watching, null);
  await ann.say(game({ id: '8', mode: 'cpu', black: 'Norm', ucis: [] })); assert.deepEqual(eve.took('game'), []);
});
test('not your own game, not another tournament, not with a block, and not in fog', async () => {
  let r = await room(); await r.ann.say(watch); assert.equal(r.ann.took('tour_none').length, 1);
  await r.eve.say({ ...watch, id: 'ZZZZ2345' }); assert.equal(r.eve.took('tour_none').length, 1);
  r = await room({ blocks: [[2, 3]] }); await r.eve.say(watch); assert.equal(r.eve.took('tour_none').length, 1);
  r = await room(); await r.ann.say(game({ fog: true })); await r.bob.say(game({ id: '4', fog: true })); await r.eve.say(watch); assert.equal(r.eve.took('tour_none').length, 1);
});
test('the page says which game it likes best', async () => {
  const r = await room(), g2 = 'tour' + TOUR + 'zzzzzzzzzz', cat = r.join(4, 'Cat', beat(g2)); r.join(5, 'Dan', beat(g2)); await cat.say(game({ id: '1', white: 'Cat', black: 'Dan' }));
  await r.eve.say({ ...watch, order: ['Dan', 'Ann'] }); let [m] = r.eve.took('game'); assert.equal(m.game.white, 'Cat'); assert.equal(m.more, true);
  await r.eve.say({ ...watch, order: ['Bob', 'Dan'] }); [m] = r.eve.took('game'); assert.equal(m.game.white, 'Ann');
});
test('reactions reach both players at once, with a name', async () => {
  const { ann, bob, eve, join } = await room(), zed = join(6, 'Zed'), cat = join(7, 'Cat'); await eve.say(watch); await zed.say(watch); for (const p of [ann, bob, eve, zed]) p.took('');
  await eve.say({ t: 'react', kind: 0 }); await eve.say({ t: 'react', kind: 0 });   // the second one is too fast
  await zed.say({ t: 'react', kind: 9 }); await cat.say({ t: 'react', kind: 1 });   // no such thing, and not watching
  assert.deepEqual(zed.took('react'), [{ t: 'react', kind: 0, by: 'Eve' }]); assert.deepEqual(eve.took('react'), []); assert.deepEqual(cat.took('react'), []);
  assert.deepEqual(ann.took('react'), [{ t: 'react', kind: 0, by: 'Eve', ply: 2, gid: GID, id: '7' }]); assert.deepEqual(bob.took('react'), [{ t: 'react', kind: 0, by: 'Eve', ply: 2, gid: GID, id: '' }]);
  await ann.say(game({ over: true, res: 'White wins', ucis: ['e2e4', 'e7e5', 'g1f3'] })); await zed.say({ t: 'react', kind: 4 }); assert.deepEqual(ann.took('react').map(m => [m.by, m.ply]), [['Zed', 3]]);   // a late one
});
test('whoever haunts a game from the crowd is never named in it', async () => {
  const { h, ann, bob, eve, join } = await room(), zed = join(6, 'Zed'); await eve.say(watch); await zed.say(watch); for (const p of [ann, bob, eve, zed]) p.took('');
  const haunt = async (by, gid) => (await h.fetch(new Request('https://hub/admin/send', { method: 'POST', body: JSON.stringify({ to: [1, 2], msg: { t: 'haunt', op: {} }, by, gid }) }))).json();
  assert.deepEqual(await haunt(3, GID), { sent: 2, named: false }); assert.deepEqual(ann.took('haunt'), [{ t: 'haunt', op: {} }]);
  await eve.say({ t: 'react', kind: 0 }); assert.equal(eve.took('react_no').length, 1);
  await eve.say({ ...watch, order: ['Bob'] }); await eve.say({ t: 'react', kind: 0 });   // nor from the other player's side
  for (const p of [ann, bob, zed]) assert.deepEqual(p.took('react'), []);
  await zed.say({ t: 'react', kind: 0 }); assert.equal(ann.took('react').length, 1); assert.equal((await haunt(6, GID)).named, true);   // too late: they know
  await ann.say(game({ id: '8' })); const r = hub({ friends: [[3, 1], [1, 3]] }), a = r.join(1, 'Ann'), e = r.join(3, 'Eve'); await a.say(game({ mode: 'cpu' })); await e.say({ t: 'watch', name: 'ann' });
  await r.h.fetch(new Request('https://hub/admin/send', { method: 'POST', body: JSON.stringify({ to: [1], msg: { t: 'haunt', op: {} }, by: 3, gid: null }) })); a.took(''); await e.say({ t: 'react', kind: 0 }); assert.deepEqual(a.took('react'), []);
  await a.say(game({ id: '9', mode: 'cpu' })); await e.say({ t: 'react', kind: 0 }); assert.equal(a.took('react')[0].by, 'Eve');   // the next game is a clean one
});
test('friends still watch as before, and can throw things too', async () => {
  const r = hub({ friends: [[3, 1], [1, 3]] }), ann = r.join(1, 'Ann'), eve = r.join(3, 'Eve'); await ann.say(game({ mode: 'cpu', black: 'Norm' })); await eve.say({ t: 'watch', name: 'ann' });
  const [m] = eve.took('game'); assert.equal(m.tour, undefined); ann.took(''); await eve.say({ t: 'react', kind: 2 });
  assert.deepEqual(ann.took('react'), [{ t: 'react', kind: 2, by: 'Eve', ply: 2, gid: '', id: '7' }]);
  await ann.say({ t: 'game_clear' }); assert.equal(eve.took('game_gone').length, 1); assert.equal(eve.a().watching, 1);   // a friend waits for the next game
});
test('friends, and only friends, see an open FPS room', async () => {
  const r = hub({ friends: [[1, 2]] }), ann = r.join(1, 'Ann'), bob = r.join(2, 'Bob'), eve = r.join(3, 'Eve'), room = { code: 'ABCD2', kind: 'zom', n: 3, max: 8, on: true };
  await ann.say({ t: 'fps', room: { ...room, extra: 'x' } }); let [m] = bob.took('presence'); assert.deepEqual(m.fps, room); assert.equal(eve.took('presence').length, 0);
  await ann.say({ t: 'fps', room }); assert.equal(bob.took('presence').length, 0);   // nothing new
  await ann.say({ t: 'fps', room: null }); [m] = bob.took('presence'); assert.ok(!('fps' in m));
  for (const bad of [{ ...room, code: '<b>x' }, { ...room, kind: 'evil' }, 'x', 5]) { await ann.say({ t: 'fps', room: bad }); assert.equal(bob.took('presence').length, 0); }
  await ann.say({ t: 'fps', room }); await ann.say({ t: 'hello', hide: true, share: false }); bob.took(''); const l = r.h.presenceOf(1, 'Ann'); assert.ok(!l.online && !l.fps);
});
