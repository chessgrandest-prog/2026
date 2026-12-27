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
  return { join, store };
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
test('reactions reach both players when the game is over, without a name', async () => {
  const { ann, bob, eve, join, store } = await room(), zed = join(6, 'Zed'); await eve.say(watch); await zed.say(watch); for (const p of [ann, bob, eve, zed]) p.took('');
  await eve.say({ t: 'react', kind: 0 }); await eve.say({ t: 'react', kind: 0 });   // the second one is too fast
  await zed.say({ t: 'react', kind: 9 }); await zed.say({ t: 'react', kind: 1 });
  assert.deepEqual(eve.took('react'), [{ t: 'react', kind: 1 }]); assert.deepEqual(zed.took('react'), [{ t: 'react', kind: 0 }]);
  assert.deepEqual([...ann.took('react'), ...ann.took('crowd'), ...bob.took('react'), ...bob.took('crowd')], []);   // nothing during the game
  await ann.say(game({ over: true, res: 'White wins', ucis: ['e2e4', 'e7e5', 'g1f3'] }));
  const [x] = ann.took('crowd'), [y] = bob.took('crowd'); assert.deepEqual(x, { t: 'crowd', gid: GID, id: '7', list: [[2, 0], [2, 1]] }); assert.deepEqual(y, { ...x, id: '' });
  assert.ok(!/Eve|Zed|"uid"/.test(JSON.stringify([x, y]))); assert.equal(store.has('r:1'), false);
  await ann.say(game({ over: true, res: 'White wins', ucis: ['e2e4', 'e7e5', 'g1f3'] })); assert.equal(ann.took('crowd').length, 0);   // told once
  await new Promise(r => setTimeout(r, 750)); await eve.say({ t: 'react', kind: 4 }); assert.deepEqual(ann.took('crowd')[0].list, [[3, 4]]);   // a late one comes at once
});
test('friends still watch as before, and can throw things too', async () => {
  const r = hub({ friends: [[3, 1], [1, 3]] }), ann = r.join(1, 'Ann'), eve = r.join(3, 'Eve'); await ann.say(game({ mode: 'cpu', black: 'Norm' })); await eve.say({ t: 'watch', name: 'ann' });
  const [m] = eve.took('game'); assert.equal(m.tour, undefined); await eve.say({ t: 'react', kind: 2 }); ann.took('');
  await ann.say(game({ mode: 'cpu', black: 'Norm', over: true })); assert.deepEqual(ann.took('crowd'), [{ t: 'crowd', gid: '', id: '7', list: [[2, 2]] }]);
  await ann.say({ t: 'game_clear' }); assert.equal(eve.took('game_gone').length, 1); assert.equal(eve.a().watching, 1);   // a friend waits for the next game
});
