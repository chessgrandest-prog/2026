// Ranked Blunderground: one against one, first to three duels, with a rating of its own.
// Runs inside the live hub (accounts/hub.js). Browsers talk over the live connection they already have: { t: 'rk', do: ... }, and are
// answered with the whole match as they may see it, so a message that gets lost does no harm. The page is public/fps/ranked.js.
//
// The two computers fight the duels between themselves, as in every online duel. What the server keeps in its own hands:
//   who plays whom (whoever is searching), the picks (secret until both are in), the arena, the clock, the score and the rating
//   a duel counts at once when the loser admits it. A win that nobody confirms counts after LATE, because silence is no way out
//   two different stories, or a broken connection: the duel is fought again, once per match. After that the match counts for nobody
//     and is a strike for both. Strikes with STRIKES different people within a week close ranked for a day
//   whoever leaves, or is away for longer than AWAY, loses the match. Reloading the page during a duel loses that duel
//   before the first pick each player bans one piece, or none. Both in secret, and both bans go for both players, for the whole match
//   only FEW matches a day between the same two people are rated, and a brand-new opponent is worth half
//   a match in which the owner's mod menu was used counts for nobody (the seeds are in haunts, see admin.js)
import { START, expected, kFactor } from './games.js';
import { haunted } from './admin.js';
import { earned, myBadge, openSeason, pastSeasons, seasonInfo } from './seasons.js';

export const NEED = 3, FEW = 3, PLACED = 5, FOES = 2;   // PLACED, FOES: matches and different opponents before you are on the ladder
export const JOIN = 45e3, BAN = 20e3, PICK = 30e3, READY = 30e3, DUEL = 105e3, LATE = 15e3, AWAY = 30e3, HOUR = 36e5, DAY = 864e5;   // a duel lasts 75 seconds
export const RANKS = [[1550, 'Grandmurderer'], [1400, 'Grim Reaper'], [1275, 'Hitman'], [1150, 'Loose Cannon'], [0, 'Pawn Shop']];   // Ryan's names. Everybody starts at 1200
export const rankName = (rating, n) => n < PLACED ? '' : RANKS.find(r => rating >= r[0])[1];
const STRIKES = 3, FLOOR = 100, SAVES = 20;
const PIECES = 'pnbrqk', CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', KEY = 'rk:';
const makeCode = () => [...crypto.getRandomValues(new Uint8Array(5))].map(n => CODE[n % CODE.length]).join('');
const seedOf = () => crypto.getRandomValues(new Uint32Array(1))[0] % 1e9 + 1;
const noTable = e => /no such table/i.test(String(e && e.message));

// ----- the rules of a match. Nothing here talks to anybody -----
export function makeMatch(id, code, a, b, rated, now) {   // a hosts the connection between the two
  const p = x => ({ uid: x.uid, name: x.name, page: x.page, rating: x.rating, n: x.n, linked: false, ban: null, pick: '', last: '', ready: false, rep: undefined, away: 0 });
  return { id, code, rated, p: [p(a), p(b)], w: [0, 0], st: 'join', n: 0, k: 1, until: now + JOIN, bad: 0, cuts: 0, seed: 0, seeds: [], last: null, end: null, bans: null };   // bans: null until both have chosen, then [a's, b's], '' for nobody. Matches from before there were bans don't have it
}
const over = (m, won, why) => { m.st = 'over'; m.end = { won, why }; m.until = 0; };
function next(m, now) {   // the next duel, as soon as the two computers can reach each other
  for (const p of m.p) { p.pick = ''; p.ready = false; p.rep = undefined; }
  if (m.p.every(p => p.linked) && m.bans === null) { m.st = 'ban'; m.until = now + BAN; for (const p of m.p) p.ban = null; }
  else if (m.p.every(p => p.linked)) { m.st = 'pick'; m.n++; m.until = now + PICK; } else { m.st = 'join'; m.until = now + JOIN; }
}
const isPiece = v => typeof v === 'string' && v.length === 1 && PIECES.includes(v);
export const allowed = m => [...PIECES].filter(t => !(m.bans || []).includes(t));
function banned(m, now) { m.bans = m.p.map(p => p.ban || ''); next(m, now); }   // whoever did not choose in time bans nobody
function point(m, i, how, now) {   // i won this duel
  m.w[i]++; m.last = { won: i, how };
  if (m.w[i] >= NEED) over(m, i, 'score'); else next(m, now);
}
function again(m, how, now) { m.last = { won: null, how }; if (++m.bad > 1) over(m, null, 'clash'); else next(m, now); }
function fight(m, now, seed) {
  for (const p of m.p) { if (!p.pick) { const l = allowed(m); p.pick = p.last || l[Math.floor(Math.random() * l.length)]; } p.last = p.pick; p.ready = false; p.rep = undefined; }
  m.st = 'duel'; m.seed = seed; m.seeds.push(seed); m.until = now + READY;
}
const both = m => m.p.every(p => p.ready);
const unlink = m => { m.k++; for (const p of m.p) p.linked = false; };   // k: which connection between the two this is. Both pages start a new one when it changes
export function act(m, i, o, now, seed = seedOf) {   // what player i says. Returns whether it changed anything
  const p = m.p[i], q = m.p[1 - i]; if (m.st === 'over') return false;
  if (o.do === 'leave') { over(m, m.st === 'join' && !m.n ? null : 1 - i, 'left'); return true; }   // before the first pick nothing has begun
  if (o.do === 'linked') { if (p.linked || o.k !== m.k) return false; p.linked = true; if (m.st === 'join' && q.linked) next(m, now); return true; }
  if (o.do === 'cut') {   // the connection between the two is gone
    if (!p.linked || o.k !== m.k) return false; unlink(m);
    if (m.st === 'pick') { if (++m.cuts > 3) over(m, null, 'clash'); else { m.st = 'join'; m.until = now + JOIN; m.n--; p.pick = q.pick = ''; } return true; }
    if (m.st === 'ban') { if (++m.cuts > 3) over(m, null, 'clash'); else { m.st = 'join'; m.until = now + JOIN; } return true; }
    if (m.st !== 'duel') return true; if (!both(m)) { m.last = null; if (++m.cuts > 3) over(m, null, 'clash'); else next(m, now); return true; }   // nobody has fired yet
    if (p.rep === undefined) p.rep = null; settle(m, now); return true;
  }
  if (o.n !== m.n) return false;
  if (o.do === 'ban' && m.st === 'ban') { p.ban = isPiece(o.p) ? o.p : ''; if (q.ban !== null) banned(m, now); return true; }
  if (o.do === 'pick' && m.st === 'pick') { p.pick = isPiece(o.p) && allowed(m).includes(o.p) ? o.p : ''; if (p.pick && q.pick) fight(m, now, seed()); return true; }
  if (m.st !== 'duel') return false;
  if (o.do === 'ready' && !p.ready) { p.ready = true; if (both(m)) m.until = now + DUEL; return true; }
  if (o.do === 'res' && both(m) && p.rep === undefined) { p.rep = o.won === true ? true : o.won === false ? false : null; settle(m, now); return true; }
  return false;
}
function settle(m, now) {
  const [a, b] = m.p.map(p => p.rep), gone = m.p.findIndex(p => p.away);
  if (a === false) point(m, 1, '', now); else if (b === false) point(m, 0, '', now);
  else if (gone >= 0 && m.p[1 - gone].rep !== undefined) point(m, 1 - gone, 'gone', now);   // the connection broke because one of them is gone
  else if (a !== undefined && b !== undefined) again(m, 'clash', now); else m.until = Math.min(m.until, now + LATE);
}
export function gone(m, i, now) { const p = m.p[i]; if (m.st === 'over' || p.away) return false; p.away = now; if (m.st === 'duel' && both(m) && m.p[1 - i].rep === null) settle(m, now); return true; }
export function back(m, i, page, now) {   // a live connection again. Another page: this one was reloaded, or is another tab
  const p = m.p[i]; p.away = 0; if (p.page === page || m.st === 'over') return; const was = m.st; p.page = page; unlink(m);
  if (was === 'duel') { if (both(m)) point(m, 1 - i, 'reload', now); else next(m, now); } else if (was === 'pick') { m.n--; next(m, now); } else if (was === 'ban') next(m, now);
}
export const due = m => m.st === 'over' ? m.until : Math.min(m.until, ...m.p.map(p => p.away ? p.away + AWAY : Infinity));
export function tick(m, now, seed = seedOf) {   // time went by
  if (m.st === 'over') return false; const [a, b] = m.p, out = m.p.map(p => p.away && now - p.away >= AWAY);
  if (out[0] || out[1]) { over(m, a.away && b.away ? null : out[0] ? 1 : 0, 'away'); return true; }
  if (now < m.until) return false;
  if (m.st === 'join') over(m, null, m.n ? 'clash' : 'link');
  else if (m.st === 'ban') banned(m, now);
  else if (m.st === 'pick') fight(m, now, seed());
  else if (!both(m)) { if (a.ready || b.ready) point(m, a.ready ? 0 : 1, 'late', now); else over(m, null, 'idle'); }
  else if (a.rep === true || b.rep === true) point(m, a.rep === true ? 0 : 1, 'silent', now);
  else again(m, 'clash', now);
  return true;
}
export function view(m, i, now) {
  const p = m.p[i], q = m.p[1 - i], l = m.last;
  return { id: m.id, code: m.code, host: i === 0, rated: m.rated, st: m.st, n: m.n, k: m.k, left: Math.max(0, m.until - now), me: { rating: p.rating, n: p.n, rank: rankName(p.rating, p.n), linked: p.linked, ban: p.ban ?? null, pick: p.pick, ready: p.ready, told: p.rep !== undefined },
    opp: { name: q.name, rating: q.rating, n: q.n, rank: rankName(q.rating, q.n), banned: m.st === 'ban' && q.ban !== null, picked: m.st === 'pick' && !!q.pick, ready: q.ready, claims: q.rep === true, away: q.away ? Math.max(0, q.away + AWAY - now) : 0 }, w: [m.w[i], m.w[1 - i]], need: NEED, bans: m.bans ? [m.bans[i], m.bans[1 - i]] : null,
    last: l && { won: l.won == null ? null : l.won === i, how: l.how }, ...(m.st === 'duel' ? { duel: { seed: m.seed, a: m.p[0].pick, b: m.p[1].pick } } : {}) };
}
export function newRatings(a, b, won) {   // a, b: { rating, n }. won: 0 or 1
  const e = expected(a.rating, b.rating), all = x => x.all ?? x.n, k = (x, y) => kFactor(x.n) * (all(x) >= PLACED && all(y) < PLACED ? .5 : 1), s = won === 0 ? 1 : 0;   // half against somebody who is still new. all: with the matches of earlier seasons
  return [Math.max(FLOOR, Math.round(a.rating + k(a, b) * (s - e))), Math.max(FLOOR, Math.round(b.rating + k(b, a) * (e - s)))];
}

// ----- the database -----
const standing = async (db, uid) => await db.prepare('SELECT rating, peak, n, w, foes, streak FROM fps_rank WHERE user_id = ?').bind(uid).first() || { rating: START, peak: START, n: 0, w: 0, foes: 0, streak: 0 };
const pairOf = '(a_id = ?1 AND b_id = ?2 OR a_id = ?2 AND b_id = ?1)';
const today = async (db, a, b, now) => (await db.prepare(`SELECT COUNT(*) AS c FROM fps_ranked WHERE ${pairOf} AND rated = 1 AND won IS NOT NULL AND at > ?3`).bind(a, b, now - DAY).first()).c;
export async function closedUntil(db, uid, now) {   // 0, or when this player may play ranked again
  const r = await db.prepare("SELECT COUNT(DISTINCT CASE WHEN a_id = ?1 THEN b_id ELSE a_id END) AS c, MAX(at) AS t FROM fps_ranked WHERE (a_id = ?1 OR b_id = ?1) AND why = 'clash' AND at > ?2").bind(uid, now - 7 * DAY).first();
  return r.c >= STRIKES && r.t + DAY > now ? r.t + DAY : 0;
}
// Files a finished match, and changes the ratings with it: all of it or nothing, and never twice
export async function file(db, m, now) {
  const season = await openSeason(db, now);
  const done = await db.prepare('SELECT won, why, rated, a_was, a_now, b_was, b_now FROM fps_ranked WHERE mid = ?').bind(m.id).first(); if (done) return done;
  let { won, why } = m.end, rated = m.rated ? 1 : 0, was = [null, null], is = [null, null]; const [a, b] = m.p.map(p => p.uid), st = [];
  for (const s of m.seeds) if (await haunted(db, 'duel-' + s)) { won = null; why = 'odd'; break; }
  if (won != null && rated) {
    const at = await Promise.all([standing(db, a), standing(db, b)]), met = await db.prepare(`SELECT 1 AS x FROM fps_ranked WHERE ${pairOf} AND rated = 1 AND won IS NOT NULL AND at >= ?3 LIMIT 1`).bind(a, b, season ? season.start : 0).first();   // met before, in this season
    if (season) await Promise.all(at.map(async (x, i) => { x.all = x.n + (await db.prepare('SELECT COALESCE(SUM(n), 0) AS c FROM fps_season WHERE user_id = ?').bind(m.p[i].uid).first()).c; }));
    was = at.map(x => x.rating); is = newRatings(at[0], at[1], won);
    at.forEach((x, i) => { const w = won === i, s = w ? Math.max(0, x.streak) + 1 : Math.min(0, x.streak) - 1;
      st.push(db.prepare(`INSERT INTO fps_rank (user_id, rating, peak, n, w, foes, streak, at) VALUES (?1, ?2, MAX(?2, ?3), ?4, ?5, ?6, ?7, ?8) ON CONFLICT(user_id) DO UPDATE SET
        rating = excluded.rating, peak = excluded.peak, n = excluded.n, w = excluded.w, foes = excluded.foes, streak = excluded.streak, at = excluded.at`).bind(m.p[i].uid, is[i], x.peak, x.n + 1, x.w + (w ? 1 : 0), x.foes + (met ? 0 : 1), s, now)); });
  }
  const r = { won, why, rated, a_was: was[0], a_now: is[0], b_was: was[1], b_now: is[1] };
  await db.batch([db.prepare('INSERT INTO fps_ranked (mid, a_id, b_id, aw, bw, won, why, rated, a_was, a_now, b_was, b_now, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(m.id, a, b, m.w[0], m.w[1], won, why, rated, was[0], is[0], was[1], is[1], now), ...st]);
  return r;
}
// GET /api/progress/fps/rank: your own numbers and your last matches
export async function myRank(db, uid, now) {
  await openSeason(db, now); const [code, past, season, won] = await Promise.all([myBadge(db, uid, now), pastSeasons(db, uid), seasonInfo(db, now, uid), earned(db, uid, now)]);
  const [me, l, shut] = await Promise.all([standing(db, uid),
    db.prepare(`SELECT m.*, u.display AS name FROM fps_ranked m LEFT JOIN users u ON u.id = CASE WHEN m.a_id = ?1 THEN m.b_id ELSE m.a_id END WHERE m.a_id = ?1 OR m.b_id = ?1 ORDER BY m.at DESC LIMIT 10`).bind(uid).all(), closedUntil(db, uid, now)]);
  return { ...me, code, past, season, earned: won, rank: rankName(me.rating, me.n), ranks: RANKS, placed: PLACED, foesNeed: FOES, few: FEW, shut, games: l.results.map(r => { const a = r.a_id === uid; return { name: r.name || 'Somebody who left', me: a ? r.aw : r.bw, opp: a ? r.bw : r.aw, won: r.won == null ? null : (r.won === 0) === a, why: r.why, d: r.rated && r.won != null ? (a ? r.a_now - r.a_was : r.b_now - r.b_was) : null, at: r.at }; }) };
}
export const BOARD = [`SELECT user_id, rating AS v, w, n FROM fps_rank WHERE n >= ${PLACED} AND foes >= ${FOES}`, []];
export const forget = (db, uid) => [db.prepare('DELETE FROM fps_rank WHERE user_id = ?').bind(uid), db.prepare('UPDATE fps_ranked SET a_id = 0 WHERE a_id = ?').bind(uid), db.prepare('UPDATE fps_ranked SET b_id = 0 WHERE b_id = ?').bind(uid)];

// ----- inside the hub -----
// On a connection: a.rkp = the page (every open Blunderground page has a random id), a.rk = { at, v } while that page is searching
export class Ranked {
  constructor(hub) { this.hub = hub; this.live = null; this.loading = null; this.seen = -1; }
  get store() { return this.hub.ctx.storage; }
  get db() { return this.hub.env.chess_accounts; }
  async load() {
    if (this.live) return;
    this.loading ||= this.store.list({ prefix: KEY }).then(l => { this.live = new Map([...l.values()].map(m => [m.id, m])); }).finally(() => { this.loading = null; });
    await this.loading;
  }
  next() { return this.live ? Math.min(Infinity, ...[...this.live.values()].map(due)) : Infinity; }
  async wake() { await this.hub.party.load(); await this.hub.party.wake(); }   // there is one alarm for everything, and party-hub.js looks after it
  send(ws, o) { try { ws.send(JSON.stringify({ t: 'rk', ...o })); } catch (e) {} }
  of(uid) { for (const m of this.live.values()) if (m.p.some(p => p.uid === uid) && m.st !== 'over') return m; return null; }
  pages(p, skip) { return this.hub.socks(skip).filter(x => x.a.uid === p.uid && x.a.rkp === p.page); }
  tell(m, o) { const now = Date.now(); m.p.forEach((p, i) => { for (const x of this.pages(p)) this.send(x.ws, o ? o(i) : { ev: 'm', m: view(m, i, now) }); }); }
  async keep(m) {   // after every change
    if (m.st === 'over') return this.close(m);
    this.tell(m); await this.store.put(KEY + m.id, m); await this.wake();
  }
  async close(m) {
    if (m.busy) return; m.busy = true; m.until = Date.now() + 15000; m.tries = (m.tries || 0) + 1; let r = null;
    await this.store.put(KEY + m.id, { ...m, busy: false });
    try { r = await file(this.db, m, Date.now()); } catch (e) { console.error('ranked', e); }
    m.busy = false; if (!r && m.tries < SAVES) return this.wake();   // the database did not answer. The alarm tries again
    this.live.delete(m.id); await this.store.delete(KEY + m.id);
    let up = null; if (r && r.rated && r.won != null) try { up = await Promise.all(m.p.map(async (p, i) => { const { n } = await standing(this.db, p.uid), [was, now] = i ? [r.b_was, r.b_now] : [r.a_was, r.a_now]; return { n, need: PLACED, rwas: rankName(was, n - 1), rank: rankName(now, n) }; })); } catch (e) {}   // for the big moment on the page
    this.tell(m, i => ({ ev: 'over', ...(up && up[i]), id: m.id, name: m.p[1 - i].name, w: [m.w[i], m.w[1 - i]], ...(r ? { won: r.won == null ? null : r.won === i, why: r.why, left: r.why === 'left' || r.why === 'away' ? r.won !== i : false, rated: !!r.rated, was: i ? r.b_was : r.a_was, now: i ? r.b_now : r.a_now } : { won: null, why: 'lost' }) }));
  }
  async alarm() {
    await this.load(); const now = Date.now();
    for (const m of [...this.live.values()]) if (m.st === 'over') { if (!m.busy && now >= m.until) await this.close(m); } else if (tick(m, now)) await this.keep(m);
  }

  set(ws, o) { const a = ws.deserializeAttachment(); if (!a) return null; for (const k in o) if (o[k] == null) delete a[k]; else a[k] = o[k]; this.hub.save(ws, a); return a; }
  // how many people are searching. Only Blunderground pages are told, and never who
  who(skip) {
    const l = this.hub.socks(skip).filter(x => x.a.rkp), on = new Set(l.filter(x => x.a.rk).map(x => x.a.uid));
    for (const x of l) { const n = on.size - (on.has(x.a.uid) ? 1 : 0); if ((x.a.rkn || 0) !== n) { this.set(x.ws, { rkn: n || null }); this.send(x.ws, { ev: 'who', n }); } }
  }
  async seek(ws, m) {
    const db = this.db, now = Date.now(); let a = ws.deserializeAttachment(); let shut;
    try { await openSeason(db, now); shut = await closedUntil(db, a.uid, now); await standing(db, a.uid); } catch (e) { return this.send(ws, { ev: 'no', msg: noTable(e) ? 'Ranked is not set up on the server yet.' : 'The server did not answer. Try again.' }); }
    if (shut) return this.send(ws, { ev: 'shut', until: shut });
    for (const x of this.hub.socks()) if (x.a.uid === a.uid && x.a.rk && x.ws !== ws) { this.set(x.ws, { rk: null }); this.send(x.ws, { ev: 'off' }); }   // one search per player: the newest
    a = this.set(ws, { rk: { at: Date.now(), v: Math.floor(+m.v) || 0 } }); if (!a) return; this.send(ws, { ev: 'on' });
    await this.pair(ws); this.who();
  }
  async pair(ws) {   // whoever is searching, longest wait first
    const db = this.db, me = () => { const a = ws.readyState === 1 && ws.deserializeAttachment(); return a && a.rk && !this.of(a.uid) ? a : null; }; let a = me(); if (!a) return;
    for (const { ws: other, a: { uid, rk } } of this.hub.socks(ws).filter(x => x.a.rk && x.a.uid !== a.uid).sort((x, y) => x.a.rk.at - y.a.rk.at)) {
      if (rk.v !== a.rk.v) { this.send(rk.v > a.rk.v ? ws : other, { ev: 'old' }); if (rk.v > a.rk.v) { this.set(ws, { rk: null }); return; } this.set(other, { rk: null }); continue; }
      let x, y, n; try { if (await db.prepare('SELECT 1 AS x FROM blocks WHERE user_id = ?1 AND blocked_id = ?2 OR user_id = ?2 AND blocked_id = ?1').bind(a.uid, uid).first()) continue; [x, y, n] = await Promise.all([standing(db, uid), standing(db, a.uid), today(db, uid, a.uid, Date.now())]); } catch (e) { return; }
      a = me(); const b = other.readyState === 1 && other.deserializeAttachment(); if (!a) return; if (!b || !b.rk || this.of(b.uid)) continue;   // things may have changed during those questions
      const m = makeMatch(crypto.randomUUID(), makeCode(), { uid, name: b.name, page: b.rkp, ...x }, { uid: a.uid, name: a.name, page: a.rkp, ...y }, n < FEW, Date.now());
      this.live.set(m.id, m); this.set(ws, { rk: null }); this.set(other, { rk: null }); return this.keep(m);
    }
  }
  async message(ws, a, m) {
    await this.load(); const what = String(m.do), page = String(m.page || '').slice(0, 24);
    if (what === 'here') {   // a page connected, or connected again
      if (!/^[a-z0-9]{6,24}$/.test(page)) return; a = this.set(ws, { rkp: page }); const g = this.of(a.uid), i = g ? g.p.findIndex(p => p.uid === a.uid) : -1; this.who();
      if (!g) return this.send(ws, { ev: 'none' });
      if (g.p[i].page !== page && this.pages(g.p[i], ws).length) return this.send(ws, { ev: 'else' });   // the match is going on in another tab
      back(g, i, page, Date.now()); return this.keep(g);
    }
    if (!a.rkp) return;
    if (what === 'seek') { const g = this.of(a.uid); return g ? this.send(ws, g.p.some(p => p.uid === a.uid && p.page === a.rkp) ? { ev: 'm', m: view(g, g.p.findIndex(p => p.uid === a.uid), Date.now()) } : { ev: 'else' }) : this.seek(ws, m); }
    if (what === 'stop') { this.set(ws, { rk: null }); this.send(ws, { ev: 'off' }); return this.who(); }
    const g = this.live.get(String(m.id)), i = g ? g.p.findIndex(p => p.uid === a.uid && p.page === a.rkp) : -1; if (i < 0) return;
    if (act(g, i, { ...m, do: what }, Date.now())) return this.keep(g);
  }
  async gone(ws, a) {   // a connection closed
    if (!a.rkp) return; await this.load(); if (a.rk) this.who(ws);
    const g = this.of(a.uid), i = g ? g.p.findIndex(p => p.uid === a.uid) : -1; if (i < 0 || g.p[i].page !== a.rkp || this.pages(g.p[i], ws).length) return;
    if (gone(g, i, Date.now())) await this.keep(g);
  }
}
