// Tournaments made by players. accounts/tour-rules.js has the rules, this file has the database and the requests.
// The games themselves are normal online games: both players check in and report to games.js under the id that was handed out here,
// and the tournament reads the result from the games table. There is no timer on the server. Whoever looks at a tournament moves it on.
import { plan, standings, begun, puzzleTable, highlights, raceHighlights, SEEN, RACE_GRACE, RACE_MISS } from './tour-rules.js';
import { classOf } from './games.js';

const CLOCKS = new Set(['1|0', '2|1', '3|0', '3|2', '5|0', '5|3', '10|0', '10|5', '15|10', '30|0']);
const VARIANTS = new Set(['std', 'c960', 'koth', 'three', 'anti', 'atomic', 'horde', 'race', 'crazy', 'fog']);
const LENGTHS = new Set([15, 20, 30, 45, 60, 90, 120]);
const RACE_LENGTHS = new Set([5, 10, 15]), RACE_SIZE = 90, RACE_FILE = '/puzzles/race.txt';
const MAX = { round: 10, arena: 60, puzzle: 60 }, MAX_MINE = 3, RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '0-0']);
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', ID = /^[A-Z2-9]{8}$/, GID = /^tour[A-Za-z0-9]{10,26}$/;
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const no = (error, status = 400) => json({ error }, status);
const noTable = e => /no such table: tour/.test(String(e && e.message));
const random = (n, set) => [...crypto.getRandomValues(new Uint8Array(n))].map(x => set[x % set.length]).join('');

// ----- questions from games.js -----
// Game ids that start with 'tour' belong to a tournament. Only the two players it was made for can use one, with the colors they were given.
export async function tourAllows(db, gid, white, black) {
  if (!gid.startsWith('tour')) return true;
  try { const g = await db.prepare('SELECT white_id, black_id FROM tour_games WHERE gid = ?').bind(gid).first(); return !!g && g.white_id === white && g.black_id === black; }
  catch (e) { if (noTable(e)) return false; throw e; }
}
export async function tourCasual(db, gid) {
  if (!gid.startsWith('tour')) return false;
  try { const t = await db.prepare('SELECT t.rated FROM tour_games g JOIN tours t ON t.id = g.tour_id WHERE g.gid = ?').bind(gid).first(); return !t || !t.rated; }
  catch (e) { if (noTable(e)) return true; throw e; }
}
// called when an account is deleted. Results stay, under "Deleted player"
export async function tourForget(db, uid, now) {
  try {
    await db.batch([
      db.prepare("UPDATE tours SET status = 'off', ended = ? WHERE owner = ? AND status = 'new'").bind(now, uid),
      db.prepare("DELETE FROM tour_players WHERE user_id = ? AND tour_id IN (SELECT id FROM tours WHERE status IN ('new', 'off'))").bind(uid),
      db.prepare('UPDATE tour_players SET gone = 1, looking = 0 WHERE user_id = ? AND gone = 0').bind(uid)
    ]);
  } catch (e) { if (!noTable(e)) throw e; }
}

// ----- reading and moving on -----
async function load(db, id) {
  const [t, p, g] = await Promise.all([
    db.prepare('SELECT * FROM tours WHERE id = ?').bind(id).first(),
    db.prepare('SELECT p.*, u.display AS name FROM tour_players p LEFT JOIN users u ON u.id = p.user_id WHERE p.tour_id = ? ORDER BY p.joined, p.user_id').bind(id).all(),
    db.prepare('SELECT t.*, g.status AS gs, g.w_res, g.b_res, g.w_beat, g.b_beat, g.reason, g.plies, g.w_before, g.b_before FROM tour_games t LEFT JOIN games g ON g.gid = t.gid WHERE t.tour_id = ? ORDER BY t.paired, t.gid').bind(id).all()
  ]);
  if (!t) return null;
  const solves = t.kind === 'puzzle' ? (await db.prepare('SELECT * FROM tour_solves WHERE tour_id = ?').bind(id).all()).results : [];
  return { t, players: p.results, games: g.results, solves };
}
async function blocksIn(db, s) {   // an arena never pairs two players when one has blocked the other
  if (s.t.kind !== 'arena' || s.t.status !== 'on') return new Set();
  const r = await db.prepare('SELECT b.user_id AS a, b.blocked_id AS b FROM blocks b JOIN tour_players p ON p.user_id = b.user_id AND p.tour_id = ?1 JOIN tour_players q ON q.user_id = b.blocked_id AND q.tour_id = ?1').bind(s.t.id).all();
  return new Set(r.results.flatMap(x => [x.a + '|' + x.b, x.b + '|' + x.a]));
}
const change = (db, table, set, where, args) => { const k = Object.keys(set); return db.prepare(`UPDATE ${table} SET ${k.map(x => x + ' = ?').join(', ')} WHERE ${where}`).bind(...k.map(x => set[x]), ...args); };
async function apply(db, t, p, now) {
  const list = [];
  for (const [gid, set] of p.games) list.push(change(db, 'tour_games', set, 'gid = ? AND res IS NULL', [gid]));
  for (const [uid, set] of p.players) list.push(change(db, 'tour_players', set, 'tour_id = ? AND user_id = ?', [t.id, uid]));
  for (const g of p.add) list.push(db.prepare('INSERT INTO tour_games (gid, tour_id, round, white_id, black_id, paired, due) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind('tour' + t.id + random(10, LETTERS.toLowerCase()), t.id, g.round, g.white, g.black, now, g.due));
  if (Object.keys(p.tour).length) list.push(change(db, 'tours', p.tour, 'id = ?', [t.id]));
  await db.batch(list);
}
// Do whatever is due. Two requests at once must not make the same pairings twice, so one takes the turn and the other just reads.
async function advance(env, id, now) {
  const db = env.DB, tell = new Set();
  let s = await load(db, id);
  const next = async () => plan(s.t, s.players, s.games, now, await blocksIn(db, s), s.solves);
  if (!s || !await next()) return s;
  const until = now + 8000 + Math.random();
  const got = await db.prepare('UPDATE tours SET busy = ? WHERE id = ? AND busy < ?').bind(until, id, now).run();
  if (!got.meta || got.meta.changes !== 1) return s;
  try {
    for (let i = 0; i < 80; i++) {   // one thing leads to the next: the last game ends, the round ends, a new round begins
      s = await load(db, id);
      const p = await next(); if (!p) break;
      await apply(db, s.t, p, now); p.tell.forEach(u => tell.add(u));
    }
  } finally { await db.prepare('UPDATE tours SET busy = 0 WHERE id = ? AND busy = ?').bind(id, until).run(); }
  await say(env, [...tell], { t: 'tour', id });
  return s;
}
async function say(env, to, msg) {   // a nudge over the live connection: the page then asks for the news itself
  if (!env.HUB || !to.length) return 0;
  try { const r = await env.HUB.get(env.HUB.idFromName('hub')).fetch('https://hub/admin/send', { method: 'POST', body: JSON.stringify({ to, msg }) }); return (await r.json()).sent || 0; } catch (e) { return 0; }
}

// ----- puzzle races -----
// The list is made when the race is made, and nobody can ask for it before the start: easy ones first, then steadily worse.
async function racePuzzles(env, url) {
  let text = ''; try { const r = await env.ASSETS.fetch(new URL(RACE_FILE, url)); if (r.ok) text = await r.text(); } catch (e) {}
  const all = text.split('\n').filter(Boolean).map(l => ({ l, r: +l.split('|')[3] })).filter(x => x.r > 0); if (all.length < RACE_SIZE * 4) return null;
  const used = new Set(), rand = crypto.getRandomValues(new Uint32Array(RACE_SIZE)), out = [];
  for (let i = 0; i < RACE_SIZE; i++) {
    const want = 450 + i * 26; let near = [];
    for (let w = 40; near.length < 8; w += 40) near = all.filter(x => !used.has(x) && Math.abs(x.r - want) <= w);
    const x = near[rand[i] % near.length]; used.add(x); out.push(x.l);
  }
  return out.join('\n');
}
const puzzleOf = l => { const [id, fen, moves, rating, themes] = l.split('|'); return { id, fen, moves: moves.split(' '), rating: +rating, themes: (themes || '').split(' ').filter(Boolean) }; };
const tableOf = s => s.t.kind === 'puzzle' ? puzzleTable(s.players.filter(p => p.gone < 2), s.solves) : standings(s.t, s.players, s.games);
// How far a player is: { marks: '1101', last: ms, done }. Every report has the whole story, so a lost one does no harm.
// Pages know the answers, so this cannot stop a cheater. It does stop nonsense: taking back a mistake, or solving faster than hands can.
async function solved(env, s, uid, b, now) {
  const { t } = s, me = s.players.find(p => p.user_id === uid), marks = String(b.marks ?? ''), had = s.solves.find(x => x.user_id === uid);
  if (t.kind !== 'puzzle' || t.status !== 'on' || !me || me.gone || now < t.began || now > t.ends + RACE_GRACE) return no('This race is not running.', 409);
  if (!/^[01]{0,90}$/.test(marks) || had && !marks.startsWith(had.marks)) return no('Bad request.');
  const ok = marks.split('1').length - 1, bad = marks.length - ok, most = Math.min(now, t.ends) - t.began, last = Math.max(had ? had.last_ms : 0, Math.min(most, Math.max(0, Math.round(+b.last) || 0)));
  if (ok * 700 + (bad - 1) * RACE_MISS > most + 3000) return no('Bad request.');
  if (had && had.marks === marks && (had.done || !b.done)) return null;
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO tour_solves (tour_id, user_id, solved, missed, last_ms, marks, done) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
      ON CONFLICT (tour_id, user_id) DO UPDATE SET solved = ?3, missed = ?4, last_ms = ?5, marks = ?6, done = MAX(done, ?7) WHERE LENGTH(marks) <= ?8 AND done = 0`).bind(t.id, uid, ok, bad, last, marks, b.done === true ? 1 : 0, marks.length),
    change(env.DB, 'tour_players', { seen: now }, 'tour_id = ? AND user_id = ?', [t.id, uid])
  ]);
  return null;
}

// ----- what a page gets to see -----
async function facts(env, s) {   // for the podium: names in place of ids
  const { t, players, games } = s, name = u => players.find(p => p.user_id === u)?.name || 'Deleted player'; let f;
  if (t.kind === 'puzzle') f = raceHighlights(tableOf(s));
  else {
    const r = await env.DB.prepare('SELECT user_id, rating FROM ratings WHERE cls = ?1 AND n >= 5 AND user_id IN (SELECT user_id FROM tour_players WHERE tour_id = ?2)').bind(classOf('chess', t.tc_min, t.tc_inc), t.id).all();
    f = highlights(t, players, games, t.variant === 'std' ? new Map(r.results.map(x => [x.user_id, x.rating])) : new Map());
  }
  const top = tableOf(s).filter(r => r.n).slice(0, 3).map(r => r.uid), pics = top.length ? (await env.DB.prepare(`SELECT user_id, avatar_v FROM profiles WHERE avatar_v > 0 AND user_id IN (${top.map(() => '?').join()})`).bind(...top).all()).results : [];
  for (const k in f) for (const u of ['a', 'b']) if (f[k][u] != null) f[k][u] = name(f[k][u]);
  if (pics.length) f.pics = Object.fromEntries(pics.map(p => [name(p.user_id), p.avatar_v]));
  return f;
}
function view(s, uid, now) {
  const { t, players, games } = s, mine = uid && t.owner === uid, me = players.find(p => p.user_id === uid), name = u => players.find(p => p.user_id === u)?.name || 'Deleted player';
  const playing = new Set(games.filter(g => !g.res && begun(g)).flatMap(g => [g.white_id, g.black_id])), played = new Set(games.flatMap(g => [g.white_id, g.black_id]));
  const table = t.kind === 'puzzle' ? tableOf(s).map(r => ({ name: name(r.uid), place: r.place, pts: r.solved, solved: r.solved, missed: r.missed, last: r.last, marks: r.marks, done: r.done, gone: !!r.gone, you: r.uid === uid, now: '' }))
    : standings(t, players.filter(p => p.gone < 2 || played.has(p.user_id)), games).map(r => {
    const p = players.find(x => x.user_id === r.uid);
    return { name: name(r.uid), place: r.place, pts: r.pts, w: r.w, d: r.d, l: r.l, tie: r.tie, form: r.form.slice(-20), hot: t.kind === 'arena' && r.run >= 2, gone: !!r.gone, you: r.uid === uid,
      now: playing.has(r.uid) ? 'playing' : t.status === 'on' && !r.gone && p.looking && now - p.seen < SEEN ? 'looking' : '' };
  });
  const list = games.filter(g => g.how !== 'void').slice(-200).map(g => ({ round: g.round, white: name(g.white_id), black: name(g.black_id), res: g.res, how: g.how, live: !g.res && begun(g), argued: !g.res && g.gs === 'disputed', ...(mine ? { gid: g.gid } : {}) }));
  const g = me && games.find(g => !g.res && (g.white_id === uid || g.black_id === uid));
  let game = null;
  if (g) {
    const white = g.white_id === uid, them = players.find(p => p.user_id === (white ? g.black_id : g.white_id));
    game = { gid: g.gid, opp: them?.name || '', color: white ? 'w' : 'b', ready: !!(white ? g.w_ready : g.b_ready), theirs: !!(white ? g.b_ready : g.w_ready) && !!them && now - them.seen < SEEN, code: g.code, due: g.due, begun: begun(g), reported: g.gs === 'pending' || g.gs === 'disputed' };
  }
  const { id, kind, tc_min: min, tc_inc: inc, variant, status, round, rounds, starts, began, ends, ended } = t;
  return { id, name: t.name, by: s.by, kind, tc: { min, inc }, variant, rated: !!t.rated, open: !!t.open, mins: t.mins, twice: !!t.twice, status, round, rounds, starts, began, ends, ended, now, max: MAX[kind],
    mine: !!mine, joined: !!me && !me.gone, left: !!me && me.gone === 1, looking: !!me && !!me.looking, table, games: list, game, ...(s.facts ? { facts: s.facts } : {}), ...(s.again ? { again: s.again } : {}) };
}
// A rematch has a code that follows from the old one, so everybody who asks for it ends up in the same tournament.
// One that was called off is skipped. Answers { id, t }, with t null as long as nobody has asked.
async function nextOf(db, id) {
  for (let i = 0; i < 6; i++) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('rematch ' + id))); id = [...h.slice(0, 8)].map(x => LETTERS[x % LETTERS.length]).join('');
    const t = await db.prepare(`SELECT t.id, t.status, u.display AS by, ${COUNT} FROM tours t LEFT JOIN users u ON u.id = t.owner WHERE t.id = ?`).bind(id).first();
    if (!t || t.status !== 'off') return { id, t };
  }
  return null;
}
async function show(env, id, uid, now) {
  const s = await advance(env, id, now); if (!s) return no('That tournament does not exist. Check the link.', 404);
  s.by = (await env.DB.prepare('SELECT display FROM users WHERE id = ?').bind(s.t.owner).first())?.display || 'Deleted player';
  if (s.t.status === 'done') { s.facts = await facts(env, s); const r = await nextOf(env.DB, id); if (r && r.t) s.again = { id: r.id, by: r.t.by || 'Deleted player', n: r.t.n, status: r.t.status, me: !!await env.DB.prepare('SELECT 1 AS x FROM tour_players WHERE tour_id = ? AND user_id = ? AND gone = 0').bind(r.id, uid).first() }; }
  return json(view(s, uid, now));
}
const COUNT = '(SELECT COUNT(*) FROM tour_players p WHERE p.tour_id = t.id AND p.gone = 0) AS n';
async function lists(env, uid, now) {
  const db = env.DB, MINE = 't.id IN (SELECT tour_id FROM tour_players WHERE user_id = ?1 AND gone < 2)';
  // some may have started or run out of time while nobody was looking
  const late = await db.prepare(`SELECT t.id FROM tours t WHERE (t.status = 'new' AND (t.starts <= ?2 OR t.created < ?2 - 604800000) OR t.status = 'on' AND (t.ends <= ?2 OR t.kind = 'round' AND t.began < ?2 - 7200000)) AND (t.open = 1 OR t.owner = ?1 OR ${MINE}) LIMIT 5`).bind(uid, now).all();
  for (const r of late.results) await advance(env, r.id, now);
  const row = r => ({ id: r.id, name: r.name, by: r.by || 'Deleted player', kind: r.kind, tc: { min: r.tc_min, inc: r.tc_inc }, variant: r.variant, rated: !!r.rated, open: !!r.open, mins: r.mins, status: r.status, n: r.n, max: MAX[r.kind], starts: r.starts, began: r.began, ends: r.ends, ended: r.ended, mine: r.owner === uid, joined: !!r.me });
  const sql = `SELECT t.*, u.display AS by, ${COUNT}, EXISTS (SELECT 1 FROM tour_players p WHERE p.tour_id = t.id AND p.user_id = ?1 AND p.gone = 0) AS me FROM tours t LEFT JOIN users u ON u.id = t.owner`;
  const [live, past] = await Promise.all([
    db.prepare(`${sql} WHERE t.status IN ('new', 'on') AND (t.open = 1 OR t.owner = ?1 OR ${MINE}) AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = t.owner AND b.blocked_id = ?1) ORDER BY t.status = 'new', t.starts IS NULL, t.starts, t.created DESC LIMIT 40`).bind(uid).all(),
    db.prepare(`${sql} WHERE t.status = 'done' AND (t.open = 1 OR t.owner = ?1 OR ${MINE}) ORDER BY t.ended DESC LIMIT 12`).bind(uid).all()
  ]);
  const done = [];
  for (const r of past.results) { const s = await load(db, r.id), top = tableOf(s), my = top.find(x => x.uid === uid); done.push({ ...row(r), winners: top.filter(x => x.place === 1 && x.n).map(x => s.players.find(p => p.user_id === x.uid)?.name || 'Deleted player').slice(0, 3), place: my && my.n ? my.place : 0 }); }
  return json({ now, live: live.results.map(row), past: done });
}

// ----- requests -----
async function create(env, uid, b, now, url, id = random(8, LETTERS)) {
  const db = env.DB, name = String(b.name || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const race = b.kind === 'puzzle', tc = race ? { min: 0, inc: 0 } : b.tc || {}, kind = race || b.kind === 'arena' ? b.kind : 'round', mins = kind === 'round' ? 0 : +b.mins, variant = race ? 'std' : b.variant, starts = b.starts == null ? null : Math.round(+b.starts);
  if (name.length < 3) return no('Give it a name of at least 3 letters.');
  if (race ? !RACE_LENGTHS.has(mins) : !CLOCKS.has(tc.min + '|' + tc.inc) || !VARIANTS.has(variant) || kind === 'arena' && !LENGTHS.has(mins)) return no('Bad request.');
  if (starts != null && !(starts > now && starts < now + 14 * 864e5)) return no('Pick a start time between now and two weeks from now.');
  const c = await db.prepare("SELECT COUNT(*) AS c FROM tours WHERE owner = ? AND status IN ('new', 'on')").bind(uid).first();
  if (c.c >= MAX_MINE) return no('You already have ' + MAX_MINE + ' tournaments going. Finish or cancel one first.', 409);
  const puzzles = race && await racePuzzles(env, url);
  if (race && !puzzles) return no('The puzzles could not be loaded. Try again in a moment.', 503);
  if (race) await db.prepare('INSERT OR REPLACE INTO tour_puzzles (tour_id, list) VALUES (?, ?)').bind(id, puzzles).run();   // first: without its table, no race is made
  await db.batch([
    db.prepare("INSERT INTO tours (id, name, owner, kind, tc_min, tc_inc, variant, rated, open, mins, twice, status, starts, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)")
      .bind(id, name, uid, kind, tc.min, tc.inc, variant, b.rated === true && !race ? 1 : 0, b.open === true ? 1 : 0, mins, kind === 'round' && b.twice === true ? 1 : 0, starts, now),
    ...(b.play === false ? [] : [db.prepare('INSERT INTO tour_players (tour_id, user_id, joined, seen) VALUES (?, ?, ?, ?)').bind(id, uid, now, now)])
  ]);
  return show(env, id, uid, now);
}

async function act(env, user, id, what, b, now, url) {
  const db = env.DB, uid = user.id, s = await advance(env, id, now); if (!s) return no('That tournament does not exist. Check the link.', 404);
  const { t, players, games } = s, me = players.find(p => p.user_id === uid), others = players.filter(p => p.user_id !== uid && p.gone < 2).map(p => p.user_id), owner = t.owner === uid;
  const mine = (set, more = '') => change(db, 'tour_players', set, 'tour_id = ? AND user_id = ?' + more, [id, uid]).run();
  const news = (to = others) => say(env, to, { t: 'tour', id });
  const over = () => no('This tournament is over.', 409);

  if (what === 'join') {
    if (me && me.gone === 2) return no('The creator removed you from this tournament.', 403);
    if (t.status === 'done' || t.status === 'off') return over();
    if (await db.prepare('SELECT 1 AS x FROM blocks WHERE user_id = ? AND blocked_id = ?').bind(t.owner, uid).first()) return no('You can\u2019t join this tournament.', 403);
    if (me) { if (me.gone) { await mine({ gone: 0, missed: 0, seen: now }, ' AND gone = 1'); await news(); } return show(env, id, uid, now); }
    if (t.kind === 'puzzle' && t.status === 'on' && t.ends - now < 30e3) return no('Too late. There is no time left to solve anything.', 409);
    if (t.kind === 'round' && t.status === 'on') return no('It has already started, and everyone plays everyone, so nobody new can join.', 409);
    // the count is part of the insert, so two people at once can't take the last seat
    const r = await db.prepare("INSERT OR IGNORE INTO tour_players (tour_id, user_id, joined, seen) SELECT ?1, ?2, ?3, ?3 WHERE (SELECT COUNT(*) FROM tour_players WHERE tour_id = ?1 AND gone = 0) < ?4 AND (SELECT status FROM tours WHERE id = ?1) = ?5").bind(id, uid, now, MAX[t.kind], t.status).run();
    if (r.meta.changes !== 1) return no('It is full. ' + MAX[t.kind] + ' players is the limit.', 409);
    await news(); return show(env, id, uid, now);
  }
  if (what === 'leave') {
    if (!me || me.gone) return show(env, id, uid, now);
    if (t.status === 'new') await db.prepare("DELETE FROM tour_players WHERE tour_id = ? AND user_id = ? AND gone = 0").bind(id, uid).run();
    else if (t.status === 'on') await mine({ gone: 1, looking: 0 }, ' AND gone = 0'); else return over();
    await news(); return show(env, id, uid, now);
  }
  if (what === 'again') {   // the same tournament once more, with everybody who was in it
    if (t.status !== 'done') return no('This tournament is not over yet.', 409);
    if (!owner && (!me || me.gone === 2)) return no('Only people who were in it can start a rematch.', 403);
    let next = await nextOf(db, id); if (!next) return no('There were enough rematches of this one. Make a new tournament.', 409);
    if (!next.t) {
      const n = /^(.*\S) (\d{1,3})$/.exec(t.name), num = ' ' + (n ? +n[2] + 1 : 2);
      const made = await create(env, uid, { name: (n ? n[1] : t.name).slice(0, 40 - num.length) + num, kind: t.kind, tc: { min: t.tc_min, inc: t.tc_inc }, variant: t.variant, rated: !!t.rated, open: !!t.open, mins: t.mins, twice: !!t.twice, play: !!me }, now, url, next.id).catch(e => { if (/UNIQUE/i.test(String(e && e.message))) return null; throw e; });
      if (made && made.status === 200) { const blocked = await db.prepare('SELECT blocked_id FROM blocks WHERE user_id = ?').bind(uid).all(), out = new Set(blocked.results.map(x => x.blocked_id)); await news(); const m = await made.json(); await say(env, others.filter(x => !out.has(x)), { t: 'tour', id: next.id, what: 'again', of: id, by: user.display, name: m.name }); return json(m); }
      if (made) return made; next = await nextOf(db, id); if (!next || !next.t) return no('That did not work. Try again.', 409);   // somebody else was a moment faster
    }
    return next.t.status === 'done' || !me ? show(env, next.id, uid, now) : act(env, user, next.id, 'join', {}, now, url);
  }
  if (what === 'solve') return await solved(env, s, uid, b, now) || show(env, id, uid, now);
  if (what === 'look') {   // arena: "find me games" on or off
    if (t.kind !== 'arena' || t.status !== 'on' || !me || me.gone) return no('This is not the time for that.', 409);
    if (b.on === false) await mine({ looking: 0 }); else await mine({ looking: me.looking || now, seen: now });
    return show(env, id, uid, now);
  }
  if (what === 'ready' || what === 'up') {
    const g = games.find(g => g.gid === b.gid && !g.res && (g.white_id === uid || g.black_id === uid)); if (!g || begun(g)) return show(env, id, uid, now);
    const white = g.white_id === uid, them = white ? g.black_id : g.white_id;
    if (what === 'ready') { await db.batch([change(db, 'tour_games', { [white ? 'w_ready' : 'b_ready']: now }, 'gid = ? AND res IS NULL', [g.gid]), change(db, 'tour_players', { seen: now }, 'tour_id = ? AND user_id = ?', [id, uid])]); }
    else {   // white opened the board, so black can come
      if (!white || !/^[A-Z2-9]{6}$/.test(String(b.code || ''))) return no('Bad request.');
      await change(db, 'tour_games', { code: b.code }, 'gid = ? AND res IS NULL', [g.gid]).run();
    }
    await news([them]); return show(env, id, uid, now);
  }
  if (what === 'invite') {
    const f = await db.prepare('SELECT u.id FROM users u JOIN friends f ON f.friend_id = u.id AND f.user_id = ? WHERE u.username = ?').bind(uid, String(b.name || '').toLowerCase()).first();
    if (!f || !me && !owner) return no('You can only invite friends.', 403);
    if (t.status === 'done' || t.status === 'off') return over();
    return json({ ok: true, there: await say(env, [f.id], { t: 'tour', id, what: 'invite', by: user.display, name: t.name }) > 0 });
  }

  // ----- the creator only -----
  if (!owner) return no('Only the creator can do that.', 403);
  if (t.status === 'done' || t.status === 'off') return over();
  if (what === 'start') {
    if (t.status === 'new') {
      if (t.kind === 'round' && players.filter(p => !p.gone).length < 2) return no('You need at least two players. Playing yourself does not count.', 409);
      const got = await db.prepare("UPDATE tours SET starts = ? WHERE id = ? AND status = 'new'").bind(now, id).run();
      if (got.meta.changes === 1) await advance(env, id, now);
    }
  } else if (what === 'cancel') {
    await db.prepare("UPDATE tours SET status = CASE WHEN status = 'on' AND (EXISTS (SELECT 1 FROM tour_games g WHERE g.tour_id = ?2 AND g.res IS NOT NULL AND g.how != 'void') OR ?3) THEN 'done' ELSE 'off' END, ended = ?1 WHERE id = ?2 AND status IN ('new', 'on')").bind(now, id, s.solves.some(x => x.solved + x.missed) ? 1 : 0).run();
    await db.prepare("UPDATE tour_games SET res = '0-0', how = 'void', ended = ? WHERE tour_id = ? AND res IS NULL").bind(now, id).run();
  } else if (what === 'remove') {
    const p = players.find(p => (p.name || '').toLowerCase() === String(b.name || '').toLowerCase() && p.gone < 2); if (!p) return no('That player is not in this tournament.', 404);
    await db.prepare('UPDATE tour_players SET gone = 2, looking = 0 WHERE tour_id = ? AND user_id = ?').bind(id, p.user_id).run();
    others.push(p.user_id);
  } else if (what === 'result') {
    const g = games.find(g => g.gid === b.gid && g.how !== 'void'); if (!g || !RESULTS.has(b.res)) return no('Bad request.');
    await db.prepare("UPDATE tour_games SET res = ?, how = 'set', ended = COALESCE(ended, ?) WHERE gid = ?").bind(b.res, now, g.gid).run();
  } else return no('Not found.', 404);
  await news(); return show(env, id, uid, now);
}

// user is null for a guest, who can look at a tournament with its link but do nothing else
export async function handleTournaments(req, env, user, path, body, now) {
  try {
    const [, , , id, what] = path.split('/'), get = req.method === 'GET';
    if (!id) return !user ? no('Not signed in.', 401) : get ? await lists(env, user.id, now) : req.method === 'POST' ? await create(env, user.id, await body(req) || {}, now, req.url) : null;
    if (!ID.test(id)) return no('That tournament does not exist. Check the link.', 404);
    if (get && !what) {
      if (user && new URL(req.url).searchParams.get('here')) await env.DB.prepare('UPDATE tour_players SET seen = ?1 WHERE tour_id = ?2 AND user_id = ?3 AND seen < ?1 - 10000').bind(now, id, user.id).run();
      return await show(env, id, user ? user.id : 0, now);
    }
    if (get && what === 'puzzles') {   // only for who is in it, and not before the start
      if (!user) return no('Not signed in.', 401);
      const s = await advance(env, id, now), me = s && s.players.find(p => p.user_id === user.id), had = s && s.solves.find(x => x.user_id === user.id);
      if (!s || s.t.kind !== 'puzzle' || s.t.status !== 'on' || !me || me.gone) return no('This race is not running.', 409);
      const r = await env.DB.prepare('SELECT list FROM tour_puzzles WHERE tour_id = ?').bind(id).first(); if (!r) return no('This race lost its puzzles.', 404);
      return json({ now, began: s.t.began, ends: s.t.ends, list: r.list.split('\n').map(puzzleOf), marks: had ? had.marks : '', last: had ? had.last_ms : 0, done: !!had && !!had.done });
    }
    if (req.method !== 'POST' || !what) return null;
    return user ? await act(env, user, id, what, await body(req) || {}, now, req.url) : no('Not signed in.', 401);
  } catch (e) { if (/no such table: tour_(puzzles|solves)/.test(String(e && e.message))) return no('Puzzle races are not switched on yet: accounts/puzzle-tournaments.sql still has to be run on the database.', 503);
    if (noTable(e)) return no('Tournaments are not switched on yet: accounts/tournaments.sql still has to be run on the database.', 503); throw e; }
}
