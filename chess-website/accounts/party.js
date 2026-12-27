// Rooms for games with more than two players: Bughouse and Puzzle Royale. The rules and the clocks live here, on the server:
// a browser only says what its player wants, and gets back what that player may see. accounts/party-hub.js keeps the rooms and carries the messages.
// Nothing in this file touches the network, the database or the time by itself, so accounts/party.test.mjs can try all of it.
//
// room = { id, kind: 'bug' | 'royale', host, open, state: 'lobby' | 'play' | 'over', people: [{ uid, name, away }], made, used, ... }
//   away = 0, or since when that player's page has been gone
// Bughouse:  seats 0 to 3. Seat 0 and 1 are White and Black on the first board, 2 and 3 Black and White on the second. Partners are 0 with 2 and 1 with 3.
//            a seat is null, { uid } or { bot }. { uid, sub } means that a bot plays for somebody whose connection is gone.
//            Bots think in the browser of one of the people here (the driver), because that costs the server nothing.
// Royale:    a player is a number (uid) or the id of a bot. Bots do not think at all: they get a time for every puzzle, dice included.
import '../public/js/bug-rules.js';

const Bug = globalThis.blBug;
export const BOTS = { pip: [500, 'Pip'], gary: [600, 'Gary'], duchess: [750, 'Duchess'], rocco: [850, 'Rocco'], colonel: [900, 'The Colonel'], norm: [1100, 'Norm'], bertha: [1200, 'Bertha'], mort: [1350, 'Mort'], vlad: [1550, 'Vlad'], hoot: [1700, 'Professor Hoot'], unit: [2000, 'Unit 64'], granny: [2400, 'Granny'] };
export const MINUTES = [1, 2, 3, 5, 10], ROYALE_MAX = 10, PEOPLE_MAX = 12, SAYINGS = 10;
export const LEAD = 4000;            // from Start to the first move
export const SUB_AFTER = 20e3;       // gone this long, and a bot takes the seat until the player is back
export const EMPTY = 60e3;           // a room nobody is in goes away
const LOBBY_GONE = 45e3, OLD = 3 * 36e5, WAIT_MAX = 15e3;
export const GET_READY = 3500, SOLVE = 45e3, TOLD = 5500, MISS = 4000, DULL = 3;   // Royale: before a puzzle, for a puzzle, after it, the price of a mistake, and rounds in a row that nobody solves
export const PUZZLES = 32;
const THROWS = 20, THROW_MS = 700, SORE = 10;   // tomatoes per game for somebody who is out, how fast, and how many make a Sore Loser
const PLIES = 10, WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const need = (ok, text) => { if (!ok) throw new Error(text); };
const person = (r, uid) => r.people.find(p => p.uid === uid), here = r => r.people.filter(p => !p.away);
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];
export const teamOf = seat => seat % 2, boardOf = seat => seat >> 1, colorOf = seat => seat === 0 || seat === 3 ? 'w' : 'b', partnerOf = seat => seat ^ 2;
const seatAt = (board, color) => [0, 1, 2, 3].find(s => boardOf(s) === board && colorOf(s) === color);
const isBot = s => !!s && !!(s.bot || s.sub);
const usedBots = r => r.kind === 'bug' ? r.seats.flatMap(s => s ? [s.bot, s.sub] : []).filter(Boolean) : r.bots;
const freeBot = (r, rnd) => pick(Object.keys(BOTS).filter(b => !usedBots(r).includes(b)), rnd);

export function make(id, kind, me, o, now) {
  const r = { id, kind, host: me.uid, open: !!o.open, state: 'lobby', people: [], made: now, used: now };
  if (kind === 'bug') Object.assign(r, { seats: [null, null, null, null], min: MINUTES.includes(o.min) ? o.min : 3 }); else r.bots = [];
  enter(r, me, now); return r;
}

// ----- coming and going -----
export function enter(r, me, now) {
  let p = person(r, me.uid);
  if (p) { p.away = 0; p.name = me.name; const s = r.kind === 'bug' && r.seats.find(s => s && s.uid === me.uid); if (s && s.sub) { delete s.sub; delete s.wait; } return; }
  need(r.people.length < PEOPLE_MAX, 'That room is full.');
  if (r.kind === 'royale' && r.state !== 'play') { if (r.people.length + r.bots.length >= ROYALE_MAX && r.bots.length) r.bots.pop(); need(r.people.length < ROYALE_MAX, 'That room is full.'); }   // a person is worth more than a bot
  p = { uid: me.uid, name: me.name, away: 0 }; r.people.push(p); r.used = now;
  if (r.kind === 'bug' && r.state !== 'play') { const free = r.seats.indexOf(null), bot = r.seats.findIndex(s => s && s.bot); if (free >= 0 || bot >= 0) r.seats[free >= 0 ? free : bot] = { uid: me.uid }; }
}
export function leave(r, uid, now, rnd) {   // for good
  r.people = r.people.filter(p => p.uid !== uid); r.used = now;
  if (r.kind === 'bug') { const i = r.seats.findIndex(s => s && s.uid === uid); if (i >= 0) r.seats[i] = r.state === 'play' ? { bot: r.seats[i].sub || freeBot(r, rnd) } : null; if (i >= 0 && r.state === 'play') r.g.names[i] = BOTS[r.seats[i].bot][1]; }
  else if (r.state === 'play' && r.g.alive.includes(uid)) { knock(r, [uid], 'left'); settle(r, now, rnd); }
  if (r.host === uid) r.host = (here(r)[0] || r.people[0] || { uid: 0 }).uid;
}
export function away(r, uid, now) { const p = person(r, uid); if (p && !p.away) { p.away = now; r.used = now; } }

// ----- the lobby -----
export function lobby(r, uid, m, now, rnd) {
  need(person(r, uid), 'You are not in that room.');
  const host = r.host === uid;
  if (m.do === 'again') { need(r.state === 'over', 'Not yet.'); r.state = 'lobby'; delete r.g; r.used = now; if (r.kind === 'bug') { r.seats = [1, 0, 3, 2].map(i => r.seats[i]); r.seats = r.seats.map(s => s && s.uid && !person(r, s.uid) ? null : s && s.uid ? { uid: s.uid } : s); } return; }   // same teams, colors swapped
  need(r.state === 'lobby', 'The game has already started.');
  if (m.do === 'sit') {
    need(r.kind === 'bug' && [0, 1, 2, 3].includes(m.seat), 'There is no such seat.'); const to = r.seats[m.seat], from = r.seats.findIndex(s => s && s.uid === uid);
    need(!to || to.bot, 'Somebody is sitting there.'); r.seats[m.seat] = { uid }; if (from >= 0) r.seats[from] = to;   // a bot moves over
    return;
  }
  need(host, 'Only whoever made the room can do that.');
  if (m.do === 'set') { if (typeof m.open === 'boolean') r.open = m.open; if (r.kind === 'bug' && MINUTES.includes(m.min)) r.min = m.min; }
  else if (m.do === 'bot') {
    if (r.kind === 'bug') {
      if (m.off) { if (r.seats[m.seat] && r.seats[m.seat].bot) r.seats[m.seat] = null; return; }
      const wants = Object.hasOwn(BOTS, m.bot) && !usedBots(r).includes(m.bot) ? m.bot : freeBot(r, rnd); need([0, 1, 2, 3].includes(m.seat) && (!r.seats[m.seat] || r.seats[m.seat].bot), 'Somebody is sitting there.'); r.seats[m.seat] = { bot: wants };
    } else if (m.off) r.bots = r.bots.filter(b => b !== m.bot);
    else { need(r.people.length + r.bots.length < ROYALE_MAX, 'The room is full.'); r.bots.push(freeBot(r, rnd)); }
  } else if (m.do === 'kick') { need(m.uid !== uid && person(r, m.uid), 'They are not here.'); leave(r, m.uid, now, rnd); (r.out = r.out || []).push(m.uid); }
  else throw new Error('Bad request.');
}
export const barred = (r, uid) => !!r.out && r.out.includes(uid);

// list: puzzles for Royale, easy to nasty: { id, fen, moves, rating }
export function start(r, uid, list, now, rnd) {
  need(r.host === uid, 'Only whoever made the room can start.'); need(r.state === 'lobby', 'The game has already started.');
  if (r.kind === 'bug') {
    r.seats = r.seats.map(s => s && (s.bot || person(r, s.uid)) ? s : null); need(r.seats.some(s => s && s.uid), 'Somebody has to play.');
    for (let i = 0; i < 4; i++) if (!r.seats[i]) r.seats[i] = { bot: freeBot(r, rnd) };
    r.g = { st: [Bug.text(Bug.start()), Bug.text(Bug.start())], clk: [0, 1].map(() => ({ w: r.min * 6e4, b: r.min * 6e4 })), since: [now + LEAD, now + LEAD], began: now + LEAD, last: ['', ''], n: [0, 0], names: r.seats.map(s => s.bot ? BOTS[s.bot][1] : person(r, s.uid).name), res: null };
  } else {
    const alive = [...r.people.map(p => p.uid), ...r.bots]; need(alive.length > 1, 'You need at least one opponent. Bots count.'); need(list && list.length, 'The puzzles did not load. Try again.');
    r.g = { list, round: 0, alive, all: alive.map(id => ({ id, name: typeof id === 'string' ? BOTS[id][1] : person(r, id).name })), out: [], dull: 0, size: alive.length }; next(r, now, rnd);
  }
  r.state = 'play'; r.used = now;
}

// ----- Bughouse -----
const running = (g, b, now) => Math.max(0, now - g.since[b]);
export const timeLeft = (g, b, c, now) => { const s = Bug.read(g.st[b]); return g.clk[b][c] - (s.turn === c ? running(g, b, now) : 0); };
function finish(r, team, why, board, now) { r.g.res = { team, why, board, at: now }; for (const b of [0, 1]) { const c = Bug.read(r.g.st[b]).turn; r.g.clk[b][c] = Math.max(0, r.g.clk[b][c] - running(r.g, b, now)); r.g.since[b] = now; } r.state = 'over'; r.used = now; }
function flags(r, now) {
  let first = null; for (const b of [0, 1]) { const c = Bug.read(r.g.st[b]).turn, left = r.g.clk[b][c] - running(r.g, b, now); if (left <= 0 && (!first || left < first.left)) first = { left, b, c }; }
  if (first) finish(r, 1 - teamOf(seatAt(first.b, first.c)), 'time', first.b, now + first.left);
}
// seat: whose move it is. Bots are moved by the driver
export function move(r, uid, seat, u, now) {
  need(r.kind === 'bug' && r.state === 'play', 'The game is over.'); const s = r.seats[seat], g = r.g; need(s, 'There is no such seat.');
  need(isBot(s) ? driver(r) === uid : s.uid === uid, 'That is not your seat.'); need(now >= g.began - 150, 'Not yet.');
  flags(r, now); if (r.state !== 'play') return;
  const b = boardOf(seat), c = colorOf(seat), st = Bug.read(g.st[b]); need(st.turn === c, 'It is not your turn.');
  const m = typeof u === 'string' && Bug.find(st, u); need(m, 'That move is not possible.');
  const after = Bug.make(st, m); if (after.got && after.got === s.want) delete s.want; g.clk[b][c] -= running(g, b, now); g.since[b] = Math.max(now, g.began); g.last[b] = u; g.n[b]++; g.st[b] = Bug.text(after); delete s.wait;
  if (after.got) { const o = Bug.read(g.st[1 - b]); o.pk[colorOf(partnerOf(seat))] += after.got; g.st[1 - b] = Bug.text(o); }   // off to the partner
  if (Bug.mated(after)) finish(r, teamOf(seat), 'mate', b, now);
}
export function resign(r, uid, now) { const i = r.kind === 'bug' ? r.seats.findIndex(s => s && s.uid === uid) : -1; need(r.state === 'play' && i >= 0, 'You are not playing.'); finish(r, 1 - teamOf(i), 'resign', boardOf(i), now); r.g.res.by = i; }
export const driver = r => { const l = here(r); return (l.find(p => r.seats.some(s => s && s.uid === p.uid)) || l[0] || {}).uid || 0; };
// words for the partner. A bot does what it is told, for a while
export function say(r, uid, n, now) {
  const i = r.kind === 'bug' ? r.seats.findIndex(s => s && s.uid === uid) : -1; need(r.state === 'play' && i >= 0 && Number.isInteger(n) && n >= 0 && n < SAYINGS, 'Bad request.');
  const p = r.seats[partnerOf(i)];
  if (isBot(p)) { if (n < 5) p.want = 'pnbrq'[n]; else if (n === 5) p.wait = now + WAIT_MAX; else if (n === 6) delete p.wait; }
  return { from: i, to: p.uid && !p.sub ? p.uid : 0 };
}

// ----- Puzzle Royale -----
const bots = g => g.alive.filter(x => typeof x === 'string');
function next(r, now, rnd) {
  const g = r.g; g.round++; g.stage = 'ready'; g.until = now + GET_READY; g.puz = g.list[(g.round - 1) % g.list.length]; g.solved = {}; g.miss = {}; g.at = {}; g.lock = {}; g.fell = []; g.plan = {};
  for (const b of bots(g)) {   // seconds after the start, or 0 for a bot that will not find it. Even Pip gets lucky
    const hard = g.puz.rating - BOTS[b][0], finds = 1 / (1 + 10 ** ((hard - 250) / 400)); g.plan[b] = rnd() < finds ? Math.round(1000 * Math.min(43, (5 + 15 * rnd() * rnd() + g.puz.moves.length) * Math.max(.6, 1 + hard / 1300))) : 0;
  }
}
function knock(r, who, why) { const g = r.g, place = g.alive.length - who.length + 1; g.alive = g.alive.filter(x => !who.includes(x)); for (const id of who) g.out.unshift({ id, round: g.round, why, place }); g.fell = [...(g.fell || []), ...who]; }
function crown(r, now) { r.g.stage = 'over'; r.g.until = 0; r.g.ended = now; r.state = 'over'; r.used = now; }
const doneCount = g => g.alive.filter(x => g.solved[x]).length;
function settle(r, now, rnd) {   // is this round over?
  const g = r.g; if (r.state !== 'play') return;
  if (g.alive.length < 2) return crown(r, now);
  if (!g.alive.some(x => typeof x === 'number')) {   // only bots left: nobody wants to watch that for long
    while (g.alive.length > 1) { const l = [...g.alive].sort((a, b) => BOTS[a][0] + rnd() * 900 - BOTS[b][0] - rnd() * 900); g.round++; knock(r, [l[0]], 'bots'); } g.fell = []; return crown(r, now);
  }
  if (g.stage !== 'solve') return;
  const done = doneCount(g), late = g.alive.filter(x => !g.solved[x]), up = now >= g.until;
  if (!up && late.length > 1) return;
  if (!late.length) { const last = g.alive.reduce((a, b) => g.solved[b].at >= g.solved[a].at ? b : a); knock(r, [last], 'slow'); }
  else if (done) knock(r, late, up ? 'time' : 'slow');
  g.dull = done ? 0 : g.dull + 1; g.stage = 'told'; g.until = now + TOLD;
}
export function tryMove(r, uid, round, u, now, rnd) {
  need(r.kind === 'royale' && r.state === 'play', 'The game is over.'); const g = r.g;
  if (g.round !== round || g.stage !== 'solve' || now >= g.until + 400 || !g.alive.includes(uid) || g.solved[uid] || (g.lock[uid] || 0) > now + 100) return false;
  const i = g.at[uid] || 1, want = g.puz.moves[i], st = position(g.puz, i), m = typeof u === 'string' && Bug.find(st, u); need(m, 'That move is not possible.');
  const mate = i === g.puz.moves.length - 1 && u !== want && Bug.check(Bug.make(st, m)) && !Bug.legal(Bug.make(st, m)).length;   // any mate is a good mate
  if (u !== want && !mate) { g.miss[uid] = (g.miss[uid] || 0) + 1; g.lock[uid] = now + MISS; return true; }
  g.at[uid] = Math.min(i + 2, g.puz.moves.length); if (i + 1 >= g.puz.moves.length) { (g.count = g.count || {})[uid] = (g.count[uid] || 0) + 1; g.solved[uid] = { at: now, ms: now - (g.until - SOLVE) }; settle(r, now, rnd); }
  return true;
}
// somebody who is out throws a tomato at a survivor. Answers how many that makes, or 0 when it does not fly
export function toss(r, uid, to, now) {
  const g = r.g; if (r.kind !== 'royale' || !g || !g.out.some(o => o.id === uid) || !g.alive.includes(to)) return 0;
  const t = (g.threw = g.threw || {})[uid] || (g.threw[uid] = { n: 0, at: 0 }); if (t.n >= THROWS || now - t.at < THROW_MS) return 0;
  t.n++; t.at = now; return t.n;
}
export const sore = n => n === SORE;

// ----- what a finished game is worth: [{ uid, xp, ids, blood }]. ids: achievements, blood: out in the first round -----
const worth = (s, c) => s.b.reduce((n, p) => n + (p && (p < 'a' ? 'w' : 'b') === c ? WORTH[p.toLowerCase()] : 0), 0) + [...s.pk[c]].reduce((n, p) => n + WORTH[p], 0);
export function rewards(r) {
  const g = r.g; if (r.state !== 'over' || !g) return [];
  if (r.kind === 'bug') return r.seats.flatMap((s, i) => {
    const b = boardOf(i); if (!s || !s.uid || s.sub || !person(r, s.uid) || g.n[b] < PLIES) return [];   // whoever left gets nothing, and neither does a game that hardly happened
    const won = g.res.team === teamOf(i), real = r.seats.some((x, k) => x && x.uid && !x.sub && teamOf(k) !== teamOf(i)), st = Bug.read(g.st[b]), c = colorOf(i), mate = r.seats[partnerOf(i)], ids = [];
    if (won && mate.uid && !mate.sub) ids.push('bugteam');
    if (won && g.res.board !== b && worth(st, c) + 5 <= worth(st, c === 'w' ? 'b' : 'w')) ids.push('bugcarry');
    return [{ uid: s.uid, xp: real ? (won ? 30 : 15) : won ? 15 : 5, ids, blood: false }];
  });
  return r.people.flatMap(({ uid }) => {
    const out = g.out.find(o => o.id === uid), won = g.alive.length === 1 && g.alive[0] === uid; if (!g.all.some(p => p.id === uid) || out && out.why === 'left') return [];
    const x = { uid, xp: 5 * ((g.count || {})[uid] || 0) + (won ? 15 : 0), ids: won && g.size >= 6 ? ['rywin'] : [], blood: !!out && out.round === 1 && g.size > 2 };
    return x.xp || x.blood ? [x] : [];
  });
}
function position(p, n) { let s = Bug.read(p.fen); for (const u of p.moves.slice(0, n)) s = Bug.make(s, Bug.find(s, u)); return s; }

// ----- time goes by. True when something changed -----
export function tick(r, now, rnd) {
  const sign = () => [r.state, r.g && r.g.stage, r.g && r.g.round, Object.keys(r.g && r.g.solved || {}).length, r.people.length, JSON.stringify(r.seats)].join(), before = sign();
  if (r.state !== 'play') for (const p of [...r.people]) if (p.away && now - p.away >= LOBBY_GONE && here(r).length) leave(r, p.uid, now, rnd);
  if (r.state === 'play' && r.kind === 'bug') {
    flags(r, now);
    if (r.state === 'play') for (const s of r.seats) { const p = s.uid && person(r, s.uid); if (p && p.away && !s.sub && now - p.away >= SUB_AFTER) s.sub = freeBot(r, rnd); }
  } else if (r.state === 'play') {
    const g = r.g;
    if (g.stage === 'ready' && now >= g.until) { g.stage = 'solve'; g.until = now + SOLVE; }
    if (g.stage === 'solve') { const t0 = g.until - SOLVE, l = bots(g).filter(b => g.plan[b] && !g.solved[b] && t0 + g.plan[b] <= now).sort((a, b) => g.plan[a] - g.plan[b]); for (const b of l) if (g.stage === 'solve') { g.solved[b] = { at: t0 + g.plan[b], ms: g.plan[b] }; settle(r, now, rnd); } settle(r, now, rnd); }
    else if (g.stage === 'told' && now >= g.until) { if (g.alive.length < 2 || g.dull >= DULL) crown(r, now); else next(r, now, rnd); }
  }
  return before !== sign();
}
export const dead = (r, now) => !here(r).length && now - Math.max(r.used, ...r.people.map(p => p.away)) >= EMPTY || r.state !== 'play' && now - r.used > OLD;
// when to look at this room again, at the latest
export function due(r) {
  const t = []; if (!here(r).length) t.push(Math.max(r.used, ...r.people.map(p => p.away)) + EMPTY);
  else for (const p of r.people) if (p.away && (r.state !== 'play' || r.kind === 'bug' && r.seats.some(s => s.uid === p.uid && !s.sub))) t.push(p.away + (r.state === 'play' ? SUB_AFTER : LOBBY_GONE));
  if (r.state !== 'play') t.push(r.used + OLD + 1);
  else if (r.kind === 'bug') for (const b of [0, 1]) t.push(r.g.since[b] + r.g.clk[b][Bug.read(r.g.st[b]).turn]);
  else { const g = r.g; t.push(g.until); if (g.stage === 'solve') for (const b of bots(g)) if (g.plan[b] && !g.solved[b]) t.push(g.until - SOLVE + g.plan[b]); }
  return Math.min(...t);
}

// ----- what one player gets to see -----
export function view(r, uid, now) {
  const v = { id: r.id, kind: r.kind, state: r.state, open: r.open, now, you: uid, host: r.host === uid, by: (person(r, r.host) || {}).name || '', people: r.people.map(p => ({ uid: p.uid, name: p.name, away: !!p.away })) };
  if (r.kind === 'bug') {
    v.min = r.min; v.seats = r.seats.map(s => !s ? null : s.bot ? { bot: s.bot, name: BOTS[s.bot][1] } : { uid: s.uid, name: (person(r, s.uid) || {}).name || '', sub: s.sub || undefined });
    v.seat = r.seats.findIndex(s => s && s.uid === uid);
    if (r.g) {
      const g = r.g; v.g = { st: g.st, clk: g.clk, since: g.since, began: g.began, last: g.last, n: g.n, names: g.names, res: g.res };
      if (r.state === 'play' && driver(r) === uid) v.drive = r.seats.flatMap((s, i) => isBot(s) ? [{ seat: i, bot: s.bot || s.sub, want: s.want, wait: s.wait }] : []);
    }
    return v;
  }
  v.bots = r.bots.map(b => ({ bot: b, name: BOTS[b][1] })); v.max = ROYALE_MAX;
  if (r.g) {
    const g = r.g, told = g.stage === 'told' || g.stage === 'over', i = g.at[uid] || 1;
    v.g = { round: g.round, stage: g.stage, until: g.until, solve: SOLVE, size: g.size, alive: g.alive, all: g.all, out: g.out, fell: g.fell, solved: Object.fromEntries(Object.entries(g.solved).map(([k, x]) => [k, x.ms])), miss: g.miss, dull: g.dull, lock: g.lock[uid] || 0, rating: g.puz.rating };
    if (g.stage !== 'ready') v.g.puz = { fen: g.puz.fen, line: g.puz.moves.slice(0, told ? undefined : i), n: g.puz.moves.length };   // the answer stays here until the round is over
    if (told) v.g.puz.id = g.puz.id;
  }
  return v;
}
// one line for the list of open rooms
export const card = r => ({ id: r.id, by: (person(r, r.host) || {}).name || '', n: r.people.length, max: r.kind === 'bug' ? 4 : ROYALE_MAX, state: r.state, min: r.min });

// Puzzles for one game out of the file of the puzzle races: rising, short ones first, and different every time
export function choose(text, rnd) {
  const all = text.split('\n').filter(Boolean).map(l => l.split('|')), out = [], used = new Set();
  for (let i = 0; i < PUZZLES; i++) {
    const want = 550 + i * 60, most = i < 5 ? 4 : i < 14 ? 6 : 8, l = all.filter(p => !used.has(p[0]) && Math.abs(+p[3] - want) <= 90 && p[2].split(' ').length <= most), p = pick(l.length ? l : all.filter(p => !used.has(p[0])), rnd); if (!p) break;
    used.add(p[0]); out.push({ id: p[0], fen: p[1], moves: p[2].split(' '), rating: +p[3] });
  }
  return out;
}
