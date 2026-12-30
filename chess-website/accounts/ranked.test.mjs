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

const SQL = ['schema.sql', 'google.sql', 'games.sql', 'games2.sql', 'games3.sql', 'progress.sql', 'weekly.sql', 'admin.sql', 'fps.sql', 'ranked.sql', 'ranked.sql', 'seasons.sql', 'seasons.sql'];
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
const link = async (a, b) => { await a.say({ do: 'linked' }); await b.say({ do: 'linked' }); if (a.m.st === 'ban') { await a.say({ do: 'ban', p: '' }); await b.say({ do: 'ban', p: '' }); } };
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

// ----- bans -----
const only = async (a, b) => { await a.say({ do: 'linked' }); await b.say({ do: 'linked' }); };
test('bans: once per match, secret until both are in, and they hold for both players in every duel', async () => {
  await meet(ann, bob); await only(ann, bob); assert.deepEqual([ann.m.st, ann.m.n, ann.m.bans], ['ban', 0, null]); await ann.say({ do: 'pick', p: 'q' }); assert.equal(ann.m.me.pick, '');
  await ann.say({ do: 'ban', p: 'q' }); assert.deepEqual([ann.m.me.ban, bob.m.opp.banned, bob.m.bans], ['q', true, null]); assert.ok(!JSON.stringify(bob.m).includes('"q"'));
  await bob.say({ do: 'ban', p: 'r' }); assert.deepEqual([ann.m.st, ann.m.n, ann.m.bans, bob.m.bans], ['pick', 1, ['q', 'r'], ['r', 'q']]);
  await ann.say({ do: 'pick', p: 'r' }); assert.equal(ann.m.me.pick, ''); await bob.say({ do: 'pick', p: 'r' }); assert.equal(bob.m.me.pick, '');   // not even your own ban
  await ann.say({ do: 'pick', p: 'n' }); await wait(31000); assert.equal(ann.m.st, 'duel'); assert.match(ann.m.duel.b, /^[pnbk]$/);
  await ann.say({ do: 'ready' }); await bob.say({ do: 'ready' }); await bob.say({ do: 'res', won: false }); assert.deepEqual([ann.m.st, ann.m.n, ann.m.bans], ['pick', 2, ['q', 'r']]);   // no second round of bans
});
test('bans: nobody has to, the same one twice is one, nonsense is none, and time runs out', async () => {
  await meet(ann, bob); await only(ann, bob); await ann.say({ do: 'ban', p: 'k' }); await bob.say({ do: 'ban', p: 'k' }); assert.deepEqual(ann.m.bans, ['k', 'k']); await ann.say({ do: 'leave' }); assert.equal(bob.over.won, true);
  await meet(ann, bob); await only(ann, bob); await ann.say({ do: 'ban', p: 'qr' }); await wait(21000); assert.deepEqual([ann.m.st, ann.m.bans], ['pick', ['', '']]); await fight(ann, bob); await ann.say({ do: 'leave' });
  await meet(ann, bob); await only(ann, bob); await ann.say({ do: 'leave' }); assert.deepEqual([bob.over.won, bob.over.why], [true, 'left']);   // leaving because of who it is loses
});
test('bans: a broken line or a reload in the middle starts them again', async () => {
  await meet(ann, bob); await only(ann, bob); await ann.say({ do: 'ban', p: 'q' }); await bob.say({ do: 'cut' }); assert.equal(ann.m.st, 'join'); await only(ann, bob); assert.deepEqual([ann.m.st, ann.m.me.ban], ['ban', null]);
  await ann.say({ do: 'ban', p: 'q' }); await ann.drop(); await ann.open('annpage3'); assert.equal(ann.m.st, 'join'); await only(ann, bob); await ann.say({ do: 'ban', p: 'b' }); await bob.say({ do: 'ban', p: '' }); assert.deepEqual(ann.m.bans, ['b', '']); await fight(ann, bob); assert.equal(ann.m.duel.a, 'n');
});
test('a match that was already going when bans came along has none', () => {
  const m = R.makeMatch('i', 'c', { uid: 1, name: 'a', page: 'x', rating: 1200, n: 0 }, { uid: 2, name: 'b', page: 'y', rating: 1200, n: 0 }, true, 0); delete m.bans; m.p.forEach(p => { delete p.ban; });
  R.act(m, 0, { do: 'linked', k: 1 }, 1); R.act(m, 1, { do: 'linked', k: 1 }, 1); assert.equal(m.st, 'pick'); assert.deepEqual(R.allowed(m).length, 6); assert.equal(R.view(m, 0, 1).bans, null);
});

// ----- seasons -----
const S = await import('./seasons.js');
const put = (p, rating, n = 9, w = 5, foes = 3) => env.DB.lite.prepare('INSERT OR REPLACE INTO fps_rank (user_id, rating, peak, n, w, foes, streak, at) VALUES (?, ?, ?, ?, ?, ?, 2, 0)').run(p.uid, rating, rating, n, w, foes);
const ladder = async p => (await p.get('/api/leaderboard?type=duel&scope=all')), upTo = async t => { await wait(t - Date.now()); };
test('seasons: the names and the moment they change', () => {
  assert.equal(S.seasonName(S.seasonOf(Date.UTC(2027, 0, 1, 5, 59))), 'December 2026'); assert.equal(S.seasonName(S.seasonOf(Date.UTC(2027, 0, 1, 6))), 'January 2027'); assert.equal(S.startOf(S.seasonOf(Date.UTC(2027, 0, 9))), Date.UTC(2027, 0, 1, 6));
  assert.equal(S.crownTitle(S.CROWN + S.seasonOf(Date.UTC(2026, 11, 30))), 'Grandmurderer of December 2026'); for (const n of [0, 5, 1003, S.CROWN, NaN, undefined]) assert.equal(S.crownTitle(n), '');
});
test('seasons: a new month writes the old one down, slides ratings halfway back, and everybody needs matches again', async () => {
  put(ann, 1500); put(bob, 1100); put(cat, 1700, 4); let r = await rank(ann); assert.deepEqual([r.season.name, r.season.last, r.past], ['December 2026', null, []]); await ann.post('/api/progress/board', { on: true });
  await upTo(Date.UTC(2027, 0, 1, 6) - 1000); assert.equal((await rank(ann)).rating, 1500); await wait(2000);
  r = await rank(ann); assert.deepEqual([r.rating, r.peak, r.n, r.w, r.foes, r.streak, r.rank], [1350, 1350, 0, 0, 0, 0, '']); assert.deepEqual(r.past, [{ season: 2026 * 12 + 11, name: 'December 2026', rating: 1500, rank: 'Grim Reaper', place: 1, n: 9, w: 5 }]);
  assert.equal((await rank(bob)).rating, 1150); r = await rank(cat); assert.deepEqual([r.past[0].place, r.past[0].rank], [null, '']);
  const l = await ladder(bob); assert.deepEqual([l.rows, l.season.name, l.season.last], [[], 'January 2027', { name: 'December 2026', rating: 1500, names: ['ann'] }]); assert.equal(l.season.ends, Date.UTC(2027, 1, 1, 6));
  for (let i = 0; i < 3; i++) await rank(ann); assert.equal(env.DB.lite.prepare('SELECT COUNT(*) AS c FROM fps_season').get().c, 3); assert.equal((await rank(ann)).rating, 1350);   // only once
  await match(ann, bob); assert.deepEqual([(await rank(ann)).n, (await rank(ann)).foes], [1, 1]);
  await upTo(Date.UTC(2027, 3, 3)); r = await R.myRank(env.DB, ann.uid, Date.now()); assert.deepEqual(r.past.map(x => x.name), ['January 2027', 'December 2026']); assert.equal(r.season.name, 'April 2027');   // months nobody opened ranked are skipped, and slide once
});
test('seasons: two servers at once close a month only once', async () => {
  put(ann, 1600); await rank(ann); await upTo(Date.UTC(2027, 0, 5)); const same = db => ({ prepare: db.prepare, batch: db.batch }); const [x, y] = [same(env.DB), same(env.DB)];
  const real = env.DB.batch; let hold; const gate = new Promise(r => { hold = r; }); x.batch = async l => { await gate; return real(l); }; const slow = S.openSeason(x, Date.now()); const fast = await S.openSeason(y, Date.now()); hold(); assert.deepEqual(await slow, fast); assert.equal((await rank(ann)).rating, 1400);
});
test('seasons: opponents count again every season, but old hands are not new', async () => {
  await match(ann, bob); await upTo(Date.UTC(2027, 0, 5)); await rank(ann); env.DB.lite.prepare('UPDATE fps_season SET n = 30').run(); env.DB.lite.prepare('UPDATE fps_rank SET rating = 1200').run(); put(ann, 1200, 6);
  await match(ann, bob); assert.equal(ann.over.now, 1220);   // bob has none this season, and 30 in the last: worth the full amount
  assert.equal((await rank(bob)).foes, 1);
});
test('seasons: the winner gets a title that can be worn, nobody else does, and a winner who hides stays hidden', async () => {
  put(ann, 1500); put(bob, 1400); await rank(ann); await upTo(Date.UTC(2027, 0, 5)); const o = await ann.get('/api/progress'), id = S.CROWN + 2026 * 12 + 11; assert.deepEqual(o.crowns, [{ level: id, title: 'Grandmurderer of December 2026' }]); assert.deepEqual((await bob.get('/api/progress')).crowns, []);
  assert.equal((await ann.post('/api/progress/title', { level: id })).body.title, 'Grandmurderer of December 2026'); assert.equal((await bob.post('/api/progress/title', { level: id })).body.error, 'There is no such title.'); assert.ok((await bob.post('/api/progress/title', { level: String(id) })).body.error);
  assert.equal((await ann.get('/api/progress')).title, 'Grandmurderer of December 2026'); assert.deepEqual((await ladder(bob)).season.last.names, ['Somebody who hides from this list']); assert.deepEqual((await rank(ann)).season.last.names, ['ann']);
});
test('seasons: what a rank is good for in the Locker, and what a profile shows', async () => {
  put(ann, 1420, 12, 8); let r = await rank(ann); assert.deepEqual(r.earned, { w: 8, top: 4, end: 0, won: 0 }); await upTo(Date.UTC(2027, 0, 5)); r = await rank(ann); assert.deepEqual(r.earned, { w: 8, top: 4, end: 4, won: 1 }); assert.deepEqual((await rank(cat)).earned, { w: 0, top: 0, end: 0, won: 0 });
  const p = await ann.get('/api/profile/ann'); assert.deepEqual([p.ranked.season, p.ranked.n, p.ranked.past[0].rank], ['January 2027', 0, 'Grim Reaper']); assert.equal((await bob.get('/api/profile/bob')).ranked, undefined);
});
test('seasons: the owner\u2019s test players can\u2019t win one', async () => {
  put(ann, 1500); put(bob, 1300); env.DB.lite.prepare('INSERT INTO test_players (user_id, created) VALUES (?, 0)').run(ann.uid); await rank(ann); await upTo(Date.UTC(2027, 0, 5)); assert.equal((await rank(ann)).past[0].place, null); assert.equal((await rank(bob)).past[0].place, 1);
});
test('ranking up: the last message says which rank it was and is', async () => {
  put(ann, 1390); put(bob, 1390); await match(ann, bob); assert.deepEqual([ann.over.rwas, ann.over.rank, ann.over.n], ['Hitman', 'Grim Reaper', 10]); assert.deepEqual([bob.over.rwas, bob.over.rank], ['Hitman', 'Hitman']);
  put(ann, 1300, 4); await match(ann, bob); assert.deepEqual([ann.over.rwas, ann.over.rank, ann.over.need], ['', 'Hitman', 5]);
});

// ----- badges -----
const ask = async c => await (await handleApi(new Request('https://test.local/api/fps/badges?c=' + c), env)).json();
test('badges: a code says whose it is, to anybody, for half a day', async () => {
  put(ann, 1420); const code = (await rank(ann)).code; assert.match(code, S.CODE); assert.equal((await rank(ann)).code, code); assert.deepEqual(await ask(code + ',' + code + ',nonsense'), { [code]: { name: 'ann', rank: 'Grim Reaper', r: 4, won: 0 } });
  assert.deepEqual(await ask(''), {}); assert.deepEqual(await ask('AAAAAAAAAAAAAAAA'), {}); await wait(S.LASTS / 2 + 1000); const next = (await rank(ann)).code; assert.notEqual(next, code); assert.deepEqual(await ask(code), {}); await wait(S.LASTS + 1000); assert.deepEqual(await ask(next), {});
  const c = (await rank(cat)).code; assert.deepEqual(await ask(c), { [c]: { name: 'cat', rank: '', r: 0, won: 0 } });
});

// ----- without the new tables -----
test('without seasons.sql ranked works as it always did, bans included', async () => {
  await start(SQL.filter(f => f !== 'seasons.sql')); await match(ann, bob); let r = await rank(ann); assert.deepEqual([r.rating, r.n, r.code, r.past, r.season], [1220, 1, '', [], null]); assert.equal((await ladder(ann)).season, null);
  await upTo(Date.UTC(2027, 0, 5)); assert.equal((await rank(ann)).rating, 1220); await match(ann, bob); assert.equal((await rank(ann)).n, 2); assert.deepEqual(await ask('AAAAAAAAAAAAAAAA'), {}); assert.deepEqual((await ann.get('/api/progress')).crowns, []);
  assert.match((await ann.get('/api/progress/fps/jobs')).error, /not set up/); assert.equal((await ann.post('/api/delete-account', { password: 'test-password' })).body.error, undefined);
});
test('a deleted account leaves nothing in the seasons', async () => {
  put(ann, 1500); await rank(ann); await upTo(Date.UTC(2027, 0, 5)); await rank(ann); await ann.post('/api/delete-account', { password: 'test-password' }); for (const t of ['fps_season', 'fps_badges', 'fps_jobs', 'fps_rank']) assert.equal(env.DB.lite.prepare('SELECT COUNT(*) AS c FROM ' + t).get().c, 0);
});

// ----- three jobs a day -----
const J = await import('../public/fps/joblist.js'), { fpsDay } = await import('./fps.js');
test('jobs: three different kinds, every one once before any comes back, and what counts', () => {
  for (const [i, l] of [J.EASY, J.ARMED, J.MODES].entries()) { const d = Math.ceil(20800 / l.length) * l.length, got = new Set(); for (let k = 0; k < l.length; k++) got.add(J.jobsOf(d + k)[i].id); assert.equal(got.size, l.length); }
  const ids = [...J.EASY, ...J.ARMED, ...J.MODES].map(j => j.id); assert.equal(new Set(ids).size, ids.length); assert.deepEqual(J.jobsOf(20815), J.jobsOf(20815));
  const of = id => [...J.EASY, ...J.ARMED, ...J.MODES].find(j => j.id === id), kill = (id, e) => J.counts(of(id), { kill: 1, in: 'ffa', by: 'n', ...e });
  assert.equal(kill('arm-t:n', { by: 't:n' }), 1); assert.equal(kill('arm-t:n', {}), 0); assert.equal(kill('heads', {}), 0); assert.equal(kill('heads', { head: true }), 1); assert.equal(kill('pawns', {}), 0); assert.equal(kill('pawns', { in: 'coop' }), 1); assert.equal(kill('wins', {}), 0);
  const end = (id, e) => J.counts(of(id), { end: 1, in: 'solo', won: true, as: 'p', ...e }); assert.equal(end('pawn', {}), 1); assert.equal(end('pawn', { as: 'k' }), 0); assert.equal(end('wins', { won: false }), 0); assert.equal(end('team', {}), 0); assert.equal(end('flags', { flags: 3 }), 3); assert.equal(end('any', {}), 0);
  assert.equal(J.reaches(of('wave'), { end: 1, in: 'surv', wave: 7 }), 7);
});
test('jobs: XP once each and for all three, under the daily limit, today only', async () => {
  const day = fpsDay(Date.now()), l = J.jobsOf(day).map(j => j.id), say = async (p, job, d = day) => (await p.post('/api/progress/fps/job', { day: d, job })).body;
  assert.deepEqual(await ann.get('/api/progress/fps/jobs'), { day, done: [], all: false, ends: (day + 1) * R.DAY + 216e5 });
  let r = await say(ann, l[0]); assert.deepEqual([r.gained, r.done, r.all], [10, [l[0]], false]); r = await say(ann, l[0]); assert.equal(r.gained, 0); await say(ann, l[1]); r = await say(ann, l[2]); assert.deepEqual([r.gained, r.all, r.done.length], [30, true, 3]); assert.equal((await ann.get('/api/progress')).xp, 50);
  assert.ok((await say(ann, 'nonsense')).error); assert.ok((await say(ann, l[0], day + 1)).error); assert.ok((await say(ann, J.jobsOf(day - 2)[0].id, day - 2)).error); assert.equal((await say(bob, J.jobsOf(day - 1)[1].id, day - 1)).gained, 10);
  env.DB.lite.prepare('UPDATE progress SET solo_today = 195').run(); await cat.post('/api/progress/solo', { kind: 'puzzle' }); env.DB.lite.prepare('UPDATE progress SET solo_today = 195').run(); assert.equal((await say(cat, l[0])).gained, 5);
});
