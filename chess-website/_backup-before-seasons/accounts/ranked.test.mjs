// Tests for ranked Blunderground duels (accounts/ranked.js): the rules of a match, the ratings, and the hub with several players.
//   node --test accounts/ranked.test.mjs
import { test, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

registerHooks({ resolve: (s, c, next) => s === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }', shortCircuit: true } : next(s, c) });
globalThis.WebSocketRequestResponsePair = class {};
const { Hub } = await import('./hub.js');
const { handleApi } = await import('./accounts.js');
const R = await import('./ranked.js');

const SQL = ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql', 'progress.sql', 'weekly.sql', 'admin.sql', 'fps.sql', 'ranked.sql', 'ranked.sql'];
function memoryD1(files) {
  const lite = new DatabaseSync(':memory:'); for (const f of files) lite.exec(readFileSync(new URL('./' + f, import.meta.url), 'utf8'));
  const prepare = text => { let args = []; const st = { bind: (...a) => { args = a; return st; }, first: async () => lite.prepare(text).get(...args) ?? null, all: async () => ({ results: lite.prepare(text).all(...args) }), run: async () => { const r = lite.prepare(text).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } }; return st; };
  return { lite, prepare, batch: async list => { lite.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.all()); lite.exec('COMMIT'); return out; } catch (e) { lite.exec('ROLLBACK'); throw e; } } };
}
let env, h, socks, store, alarmAt, ann, bob, cat;
const newHub = () => { h = new Hub({ getWebSockets: () => socks, setWebSocketAutoResponse() {}, storage: { get: async k => structuredClone(store.get(k)), put: async (k, v) => { store.set(k, structuredClone(v)); }, delete: async k => { store.delete(k); }, list: async ({ prefix }) => new Map([...store].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)])), getAlarm: async () => alarmAt, setAlarm: async t => { alarmAt = t; } } }, { chess_accounts: env.DB }); };
async function wait(ms) { const end = Date.now() + ms; while (alarmAt && alarmAt <= end) { const t = alarmAt; alarmAt = null; mock.timers.tick(Math.max(0, t - Date.now())); await h.alarm(); } mock.timers.tick(end - Date.now()); }
async function player(name) {
  const call = async (method, path, data, cookie) => { const res = await handleApi(new Request('https://test.local' + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: data ? JSON.stringify(data) : undefined }), env); return { cookie: res.headers.get('set-cookie'), body: await res.json() }; };
  const cookie = (await call('POST', '/api/register', { username: name, password: 'test-password' })).cookie.split(';')[0], uid = env.DB.lite.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  const p = { uid, name, get: async x => (await call('GET', x, null, cookie)).body, post: (x, d) => call('POST', x, d, cookie), page: name + 'page', got: [], m: null, over: null,
    async open(page = p.page) { let a = { uid, name, at: 1, hide: false, share: true, status: 'online' }; p.page = page; const ws = { readyState: 1, serializeAttachment: v => { a = structuredClone(v); }, deserializeAttachment: () => structuredClone(a), close() {}, send: s => { const o = JSON.parse(s); if (o.t !== 'rk') return; p.got.push(o); if (o.ev === 'm') p.m = o.m; if (o.ev === 'over') p.over = o; } }; p.ws = ws; socks.push(ws); await p.say({ do: 'here', page }); },
    say: o => h.webSocketMessage(p.ws, JSON.stringify({ t: 'rk', ...(p.m ? { id: p.m.id, n: p.m.n, k: p.m.k } : {}), ...o })),
    async drop() { p.ws.readyState = 3; socks.splice(socks.indexOf(p.ws), 1); await h.webSocketClose(p.ws, 1000); }, took(ev) { const l = p.got.filter(o => o.ev === ev); p.got = []; return l; } };
  await p.open(); return p;
}
async function start(files = SQL) { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 28, 18) }); env = { DB: memoryD1(files) }; socks = []; store = new Map(); alarmAt = null; newHub(); ann = await player('ann'); bob = await player('bob'); cat = await player('cat'); }
beforeEach(() => start());
const link = async (a, b) => { await a.say({ do: 'linked' }); await b.say({ do: 'linked' }); };
async function meet(a, b) { a.m = b.m = a.over = b.over = null; await a.say({ do: 'seek', v: 1 }); await b.say({ do: 'seek', v: 1 }); assert.ok(a.m && b.m && a.m.id === b.m.id); }
const fight = async (a, b) => { await a.say({ do: 'pick', p: 'n' }); await b.say({ do: 'pick', p: 'q' }); assert.equal(a.m.st, 'duel'); await a.say({ do: 'ready' }); await b.say({ do: 'ready' }); };
const duel = async (w, l) => { await fight(w, l); await w.say({ do: 'res', won: true }); await l.say({ do: 'res', won: false }); };
async function match(w, l) { await meet(w, l); await link(w, l); for (let i = 0; i < 3; i++) await duel(w, l); }
const rank = p => p.get('/api/progress/fps/rank');

test('a whole match: paired by searching, picks stay secret, first to three, both ratings move once', async () => {
  await ann.say({ do: 'seek', v: 1 }); assert.equal(bob.took('who').at(-1).n, 1); await ann.say({ do: 'stop' }); assert.equal(bob.took('who').at(-1).n, 0);
  await meet(ann, bob); assert.equal(ann.m.st, 'join'); assert.equal(ann.m.host, true); assert.equal(bob.m.host, false); assert.equal(bob.m.opp.name, 'ann'); assert.match(ann.m.code, /^[A-Z2-9]{5}$/);
  await link(ann, bob); assert.equal(ann.m.st, 'pick'); await ann.say({ do: 'pick', p: 'r' }); assert.equal(bob.m.opp.picked, true); assert.ok(!JSON.stringify(bob.m).includes('"r"'));
  await bob.say({ do: 'pick', p: 'p' }); assert.deepEqual([bob.m.duel.a, bob.m.duel.b, bob.m.duel.seed], ['r', 'p', ann.m.duel.seed]);
  await ann.say({ do: 'ready' }); await ann.say({ do: 'res', won: true }); assert.deepEqual(ann.m.w, [0, 0]);   // not before both have started
  await bob.say({ do: 'ready' }); await bob.say({ do: 'res', won: false }); assert.deepEqual([ann.m.w, bob.m.w], [[1, 0], [0, 1]]);   // the loser admits it: no need to wait
  await ann.say({ do: 'res', won: true }); assert.deepEqual(ann.m.w, [1, 0]);
  await duel(bob, ann); await duel(ann, bob); await duel(ann, bob);
  assert.deepEqual([ann.over.won, ann.over.was, ann.over.now, ann.over.w], [true, 1200, 1220, [3, 1]]); assert.deepEqual([bob.over.won, bob.over.now], [false, 1180]); assert.equal([...store.keys()].filter(k => k.startsWith('rk:')).length, 0);
  const r = await rank(ann); assert.deepEqual([r.rating, r.n, r.w, r.foes, r.streak, r.rank], [1220, 1, 1, 1, 1, '']); assert.deepEqual([r.games[0].name, r.games[0].me, r.games[0].opp, r.games[0].won, r.games[0].d], ['bob', 3, 1, true, 20]);
  assert.equal((await ann.get('/api/progress')).xp, 0); assert.equal(env.DB.lite.prepare('SELECT COUNT(*) AS c FROM ratings').get().c, 0);   // the chess ratings know nothing about it
});
test('lies: a win nobody confirms counts late, two winners fight again, and the second time it counts for nobody', async () => {
  await meet(ann, bob); await link(ann, bob); await fight(ann, bob); await ann.say({ do: 'res', won: true }); assert.equal(bob.m.opp.claims, true); await wait(14000); assert.deepEqual(ann.m.w, [0, 0]); await wait(2000); assert.deepEqual(ann.m.w, [1, 0]); assert.equal(ann.m.last.how, 'silent');
  await fight(ann, bob); await ann.say({ do: 'res', won: true }); await bob.say({ do: 'res', won: true }); assert.deepEqual([ann.m.w, ann.m.st, ann.m.last], [[1, 0], 'pick', { won: null, how: 'clash' }]);
  await fight(ann, bob); await ann.say({ do: 'res', won: true }); await bob.say({ do: 'res', won: null }); assert.deepEqual([ann.over.won, ann.over.why, ann.over.now], [null, 'clash', null]); assert.equal((await rank(ann)).n, 0);
});
test('a strike with three different people closes ranked for a day', async () => {
  const liar = ann, clash = async o => { await meet(liar, o); await link(liar, o); for (let i = 0; i < 2; i++) { await fight(liar, o); await liar.say({ do: 'res', won: true }); await o.say({ do: 'res', won: true }); } assert.equal(o.over.why, 'clash'); };
  const dan = await player('dan'); for (const o of [bob, bob, bob, cat]) await clash(o); await liar.say({ do: 'seek', v: 1 }); assert.equal(liar.took('shut').length, 0); await liar.say({ do: 'stop' }); await clash(dan);
  liar.took(''); await liar.say({ do: 'seek', v: 1 }); assert.equal(liar.took('shut').length, 1); assert.ok((await rank(liar)).shut > Date.now()); bob.took(''); await bob.say({ do: 'seek', v: 1 }); assert.equal(bob.took('on').length, 1); await bob.say({ do: 'stop' });   // the others only met one liar
  await wait(R.DAY + 1000); await liar.say({ do: 'seek', v: 1 }); assert.equal(liar.took('on').length, 1);
});
test('leaving loses the match, being away too, and coming back in time does not', async () => {
  await meet(ann, bob); await link(ann, bob); await ann.say({ do: 'leave' }); assert.deepEqual([bob.over.won, bob.over.why, ann.over.won], [true, 'left', false]);
  await meet(ann, bob); await link(ann, bob); await fight(ann, bob); await ann.drop(); assert.ok(bob.m.opp.away > 29000); await wait(20000); await ann.open(); assert.equal(bob.m.opp.away, 0); assert.equal(ann.m.st, 'duel');   // the same page: only the connection blinked
  await ann.drop(); await wait(31000); assert.deepEqual([bob.over.won, bob.over.why], [true, 'away']); await ann.open();
  await meet(ann, bob); await ann.say({ do: 'leave' }); assert.equal(bob.over.won, null);   // before the first pick
  await meet(ann, bob); await link(ann, bob); await ann.drop(); await bob.drop(); await wait(40000); assert.equal((await rank(ann)).n, 2);   // both gone: nobody
});
test('reloading or pulling the plug during a duel loses that duel, a broken line does not', async () => {
  await meet(ann, bob); await link(ann, bob); await fight(ann, bob); const k = ann.m.k; await ann.drop(); await ann.open('annpage2'); assert.deepEqual([bob.m.w, bob.m.last, bob.m.st, bob.m.k > k], [[1, 0], { won: true, how: 'reload' }, 'join', true]);
  await link(ann, bob); await fight(ann, bob); await bob.say({ do: 'cut' }); assert.equal(bob.m.st, 'duel'); await ann.drop(); assert.deepEqual([bob.m.w, bob.m.last.how], [[2, 0], 'gone']); await ann.open(); assert.equal(ann.m.st, 'join');
  await link(ann, bob); await fight(ann, bob); await bob.say({ do: 'cut' }); await ann.say({ do: 'res', won: null }); assert.deepEqual([bob.m.w, bob.m.st, bob.m.last.how], [[2, 0], 'join', 'clash']);
  await ann.say({ do: 'linked', k: 1 }); assert.equal(ann.m.me.linked, false); await link(ann, bob); assert.equal(ann.m.st, 'pick');
  await duel(bob, ann); assert.equal(bob.over.won, true);
});
test('nobody can stall: no pick gets one, not pressing Fight loses the duel, and two sleepers end it', async () => {
  await meet(ann, bob); await link(ann, bob); await ann.say({ do: 'pick', p: 'k' }); await wait(31000); assert.equal(ann.m.st, 'duel'); assert.match(ann.m.duel.b, /^[pnbrqk]$/); assert.equal(ann.m.duel.a, 'k');
  await ann.say({ do: 'ready' }); await wait(31000); assert.deepEqual([ann.m.w, ann.m.last.how], [[1, 0], 'late']); await wait(31000 * 2); assert.deepEqual([ann.over.won, ann.over.why], [null, 'idle']);
  await meet(ann, bob); await wait(46000); assert.equal(ann.over.why, 'link'); assert.equal((await rank(ann)).shut, 0);
});
test('win trading: three rated matches a day between two people, and two opponents before the ladder', async () => {
  for (let i = 0; i < 4; i++) await match(ann, bob); assert.equal(ann.over.rated, false); assert.equal((await rank(ann)).n, 3); assert.equal((await rank(ann)).foes, 1);
  await wait(R.DAY); await match(ann, bob); await match(ann, bob); const board = async p => (await p.get('/api/leaderboard?type=duel&scope=all')).rows.map(r => [r.name, r.n, r.w, r.rank]);
  assert.deepEqual(await board(ann), []); await match(ann, cat); assert.deepEqual(await board(ann), [['ann', 6, 6, R.rankName((await rank(ann)).rating, 6)]]);
  assert.deepEqual(await board(bob), []); await ann.post('/api/progress/board', { on: true }); assert.equal((await board(bob)).length, 1);   // opt-in, as everywhere
});
test('ratings: a new opponent is worth half to somebody who is not new', () => {
  assert.deepEqual(R.newRatings({ rating: 1200, n: 0 }, { rating: 1200, n: 0 }, 0), [1220, 1180]); assert.deepEqual(R.newRatings({ rating: 1200, n: 9 }, { rating: 1200, n: 0 }, 0), [1210, 1180]);
  assert.deepEqual(R.newRatings({ rating: 1200, n: 9 }, { rating: 1200, n: 9 }, 1), [1180, 1220]); assert.equal(R.newRatings({ rating: 105, n: 9 }, { rating: 105, n: 9 }, 1)[0], 100);
  assert.deepEqual([1000, 1200, 1300, 1450, 1700].map(r => R.rankName(r, 5)), ['Pawn Shop', 'Loose Cannon', 'Hitman', 'Grim Reaper', 'Grandmurderer']); assert.equal(R.rankName(1700, 4), '');
});
test('a match with the mod menu in it counts for nobody', async () => {
  await meet(ann, bob); await link(ann, bob); await duel(ann, bob); await fight(ann, bob); env.DB.lite.prepare("INSERT INTO haunts (id, gid, op, created) VALUES ('x', ?, '{}', 0)").run('duel-' + ann.m.duel.seed); await ann.say({ do: 'res', won: false }); await duel(ann, bob); await duel(ann, bob);
  assert.deepEqual([ann.over.won, ann.over.why], [null, 'odd']); assert.equal((await rank(bob)).n, 0);
});
test('guests can look at the ladder, and see only players who chose to be on it', async () => {
  const look = async q => { const r = await handleApi(new Request('https://test.local/api/leaderboard?' + q), env); return { status: r.status, body: await r.json() }; }, put = env.DB.lite.prepare('INSERT INTO fps_rank (user_id, rating, peak, n, w, foes, streak, at) VALUES (?, ?, ?, 9, 5, 3, 0, 0)');
  put.run(ann.uid, 1300, 1300); put.run(bob.uid, 1400, 1400); await ann.post('/api/progress/board', { on: true });
  const r = await look('type=duel&scope=all'); assert.equal(r.status, 200); assert.deepEqual(r.body.rows.map(x => [x.place, x.name, x.rank, x.me]), [[1, 'ann', 'Hitman', false]]); assert.equal(r.body.ranks.length, 5); assert.equal(r.body.on, false);
  assert.deepEqual((await look('type=duel&scope=friends')).body.rows, []);
  for (const q of ['type=fps&when=all', 'type=xp', '']) assert.equal((await look(q)).status, 401);
});
test('blocks, old versions, two tabs, and strangers in somebody else’s match', async () => {
  env.DB.lite.prepare('INSERT INTO blocks (user_id, blocked_id) VALUES (?, ?)').run(bob.uid, ann.uid); await ann.say({ do: 'seek', v: 1 }); await bob.say({ do: 'seek', v: 1 }); assert.equal(ann.m, null);
  await cat.say({ do: 'seek', v: 2 }); assert.equal(ann.took('old').length, 1); assert.equal(cat.m, null); await ann.say({ do: 'seek', v: 2 }); assert.equal(ann.m.opp.name, 'cat');
  await bob.say({ do: 'leave', id: ann.m.id }); assert.equal(ann.over, null); const old = ann.ws; await ann.open('annother'); assert.equal(ann.took('else').length, 1); await ann.say({ do: 'leave', id: ann.m.id }); assert.equal(ann.over, null); assert.ok(old);
});
test('the hub sleeps in the middle, and the database is away at the end', async () => {
  await meet(ann, bob); await link(ann, bob); await duel(ann, bob); newHub(); await duel(ann, bob); const real = env.DB.batch; env.DB.batch = async () => { throw new Error('away'); }; await duel(ann, bob); assert.equal(ann.over, null);
  newHub(); await wait(16000); assert.equal(ann.over, null); env.DB.batch = real; await wait(16000); assert.equal(ann.over.now, 1220); assert.equal((await rank(ann)).n, 1);
});
test('without ranked.sql ranked says so and nothing else breaks. A deleted account leaves no name', async () => {
  await match(ann, bob); await ann.post('/api/delete-account', { password: 'test-password' }); assert.equal((await rank(bob)).games[0].name, 'Somebody who left'); assert.equal(env.DB.lite.prepare('SELECT COUNT(*) AS c FROM fps_rank').get().c, 1);
  await start(SQL.filter(f => f !== 'ranked.sql')); await ann.say({ do: 'seek', v: 1 }); assert.match(ann.took('no')[0].msg, /not set up/); assert.match((await rank(ann)).error, /not set up/); assert.ok(!(await ann.get('/api/progress/fps')).error);
});
