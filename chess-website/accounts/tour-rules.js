// The rules of a tournament: who meets whom, what a result is worth, and what has to happen next.
// Nothing in here touches the database or the clock, so accounts/tournaments.test.mjs can try all of it.

export const ROUND_WAIT = 3 * 60e3;    // everyone plays everyone: this long to show up for a game
export const ARENA_WAIT = 45e3;        // arena: you just said you want to play, so be quick
export const SEEN = 75e3;              // a page that checked in this recently is still there (hidden tabs only get a turn once a minute)
export const REMATCH_WAIT = 20e3;      // arena: wait this long for somebody new before meeting the same player again
const LINK_WAIT = 4 * 60e3, ONE_REPORT = 2 * 60e3, ARGUE = 5 * 60e3, GONE = 10 * 60e3, DAY = 864e5;
export const RACE_LEAD = 8e3;           // puzzle race: from "go" to the first puzzle, so that every page has the list in time
export const RACE_GRACE = 15e3;         // and after the end, the last solves may still be on their way
export const RACE_MISS = 10e3;          // a mistake costs this long, so guessing does not pay
const RACE_LATE = 15 * 60e3;
const NOBODY = '0-0', DRAW = '1/2-1/2';

// Rounds for n seats. Everybody meets everybody once (or twice, with colors swapped). With an odd number, one player sits out each round.
export function schedule(n, twice) {
  const m = n + n % 2, out = [];
  for (let r = 0; r < m - 1; r++) {
    const games = [];
    for (let i = 0; i < m / 2; i++) {
      let a = i ? (r + i) % (m - 1) : m - 1, b = i ? (r + m - 1 - i) % (m - 1) : r;
      if (i ? i % 2 : r % 2) [a, b] = [b, a];
      if (a < n && b < n) games.push([a, b]);
    }
    out.push(games);
  }
  return twice ? [...out, ...out.map(g => g.map(([a, b]) => [b, a]))] : out;
}

// what a finished game was for one player: 'w', 'd', 'l', or null when it does not count
const outcome = (g, uid) => !g.res || g.how === 'void' || g.white_id !== uid && g.black_id !== uid ? null
  : g.res === DRAW ? 'd' : g.res === NOBODY ? 'l' : (g.res === '1-0') === (g.white_id === uid) ? 'w' : 'l';

// The table, best first. Round: 1 for a win, half for a draw, ties go by the points of the players you beat (and half of those you drew with).
// Arena: 2 for a win, 1 for a draw, and double from the third win in a row on, until you fail to win.
export function standings(t, players, games) {
  const rows = new Map(players.map(p => [p.user_id, { uid: p.user_id, pts: 0, w: 0, d: 0, l: 0, n: 0, tie: 0, run: 0, form: [], joined: p.joined, gone: p.gone }]));
  const list = games.filter(g => g.res && g.how !== 'void').sort((a, b) => t.kind === 'round' ? a.round - b.round || a.paired - b.paired : a.ended - b.ended || a.paired - b.paired);
  for (const g of list) for (const uid of [g.white_id, g.black_id]) {
    const r = rows.get(uid), o = outcome(g, uid); if (!r) continue;
    r.n++; r[o]++;
    let p = o === 'w' ? 1 : o === 'd' ? .5 : 0;
    if (t.kind === 'arena') { p *= r.run >= 2 ? 4 : 2; r.run = o === 'w' ? r.run + 1 : 0; r.form.push(p); } else r.form.push(o);
    r.pts += p;
  }
  if (t.kind === 'round') for (const g of list) for (const [uid, other] of [[g.white_id, g.black_id], [g.black_id, g.white_id]]) {
    const r = rows.get(uid), o = outcome(g, uid); if (r && rows.has(other)) r.tie += rows.get(other).pts * (o === 'w' ? 1 : o === 'd' ? .5 : 0);
  }
  const by = (a, b) => b.pts - a.pts || b.tie - a.tie || b.w - a.w || (t.kind === 'arena' ? a.n - b.n : 0);
  const out = [...rows.values()].sort((a, b) => by(a, b) || a.joined - b.joined || a.uid - b.uid);
  out.forEach((r, i) => { r.place = i && !by(out[i - 1], r) ? out[i - 1].place : i + 1; });
  return out;
}

// A puzzle race: most solved, then fewest mistakes, then whoever got there first. Rows look like those of standings()
export function puzzleTable(players, solves) {
  const by = new Map(solves.map(s => [s.user_id, s]));
  const out = players.map(p => { const s = by.get(p.user_id) || {}, solved = s.solved || 0, missed = s.missed || 0; return { uid: p.user_id, solved, missed, last: s.last_ms || 0, marks: s.marks || '', done: !!s.done, n: solved + missed, joined: p.joined, gone: p.gone }; });
  const cmp = (a, b) => b.solved - a.solved || !a.n - !b.n || a.missed - b.missed || a.last - b.last;
  out.sort((a, b) => cmp(a, b) || a.joined - b.joined || a.uid - b.uid);
  out.forEach((r, i) => { r.place = i && !cmp(out[i - 1], r) ? out[i - 1].place : i + 1; });
  return out;
}

// Something to brag about, for the podium of a finished tournament. ratings: Map of user id -> rating, for who has one.
// Everything is about games that were really played. A fact that is not there is left out.
export function highlights(t, players, games, ratings = new Map()) {
  const out = {}, list = games.filter(g => g.how === 'played' && g.res && g.res !== NOBODY && g.plies > 0), place = new Map(standings(t, players, games).map(r => [r.uid, r.place]));
  if (!list.length) return out;
  const sides = g => g.res === '0-1' ? [g.black_id, g.white_id] : [g.white_id, g.black_id], moves = g => Math.ceil(g.plies / 2), won = list.filter(g => g.res !== DRAW);
  const long = list.reduce((a, b) => b.plies > a.plies ? b : a); out.longest = { a: sides(long)[0], b: sides(long)[1], draw: long.res === DRAW, moves: moves(long) };
  if (won.length > 1) { const q = won.reduce((a, b) => b.plies < a.plies ? b : a); if (q !== long) out.quickest = { a: sides(q)[0], b: sides(q)[1], moves: moves(q) }; }
  // the biggest upset: by rating when both have one, otherwise by where the two ended up in this tournament
  let best = null;
  for (const g of won) {
    const [a, b] = sides(g), white = a === g.white_id, ra = (white ? g.w_before : g.b_before) ?? ratings.get(a), rb = (white ? g.b_before : g.w_before) ?? ratings.get(b);
    if (ra != null && rb != null && rb - ra >= 50 && (!best || rb - ra > best.gap)) best = { a, b, gap: rb - ra };
  }
  if (!best) for (const g of won) { const [a, b] = sides(g), gap = place.get(a) - place.get(b); if (gap >= 2 && (!best || gap > best.gap)) best = { a, b, gap }; if (best) best.places = true; }
  if (best) out.upset = { a: best.a, b: best.b, ...(best.places ? { places: [place.get(best.a), place.get(best.b)] } : { gap: best.gap }) };
  let run = null; const now = new Map();   // the longest row of wins
  for (const g of [...games].filter(g => g.res && g.how !== 'void').sort((a, b) => a.ended - b.ended || a.paired - b.paired)) for (const u of [g.white_id, g.black_id]) {
    const n = outcome(g, u) === 'w' ? (now.get(u) || 0) + 1 : 0; now.set(u, n); if (n >= 3 && (!run || n > run.n)) run = { a: u, n };
  }
  if (run) out.streak = run;
  return out;
}
export function raceHighlights(table) {
  const out = {}, rows = table.filter(r => r.n); let run = null;
  for (const r of rows) for (const x of r.marks.split('0')) if (x.length >= 3 && (!run || x.length > run.n)) run = { a: r.uid, n: x.length };
  if (run) out.streak = run;
  const sure = rows.filter(r => r.n >= 8).sort((a, b) => b.solved / b.n - a.solved / a.n || b.n - a.n)[0]; if (sure) out.sure = { a: sure.uid, pc: Math.round(100 * sure.solved / sure.n) };
  const wild = [...rows].sort((a, b) => b.missed - a.missed)[0]; if (wild && wild.missed >= 3 && wild !== sure) out.wild = { a: wild.uid, n: wild.missed };
  return out;
}

// Arena: put the players who are waiting together. Near each other in the table, and not the same two again and again.
export function pairArena(waiting, order, games, busy, now, blocked = new Set()) {
  const last = new Map(), whites = new Map(), at = new Map(order.map((r, i) => [r.uid, i])), out = [], met = new Map();
  for (const g of [...games].sort((a, b) => a.paired - b.paired)) {
    if (g.how === 'void') continue;
    last.set(g.white_id, g.black_id); last.set(g.black_id, g.white_id);
    whites.set(g.white_id, (whites.get(g.white_id) || 0) + 1); whites.set(g.black_id, (whites.get(g.black_id) || 0) - 1);
    const k = [g.white_id, g.black_id].sort((a, b) => a - b).join(); met.set(k, (met.get(k) || 0) + 1);
  }
  let left = [...waiting].sort((a, b) => at.get(a.user_id) - at.get(b.user_id));
  const somebodyElse = waiting.length + busy > 2;
  while (left.length > 1) {
    const a = left.shift(), again = b => last.get(a.user_id) === b.user_id || last.get(b.user_id) === a.user_id;
    const patient = b => now - Math.max(a.looking, b.looking) >= REMATCH_WAIT;
    const score = b => Math.abs(at.get(a.user_id) - at.get(b.user_id)) + (again(b) ? 100 : 0) + 3 * (met.get([a.user_id, b.user_id].sort((x, y) => x - y).join()) || 0);
    const b = left.filter(b => !blocked.has(a.user_id + '|' + b.user_id) && (!again(b) || !somebodyElse || patient(b))).sort((x, y) => score(x) - score(y))[0];
    if (!b) continue;
    left = left.filter(x => x !== b);
    const d = (whites.get(a.user_id) || 0) - (whites.get(b.user_id) || 0);
    out.push(d < 0 || !d && (a.looking + b.looking) % 2 ? [a.user_id, b.user_id] : [b.user_id, a.user_id]);
  }
  return out;
}

const begun = g => !!g.gs && (g.gs !== 'live' || g.w_beat != null && g.b_beat != null);   // the server heard from both players about this game
export { begun };

// How an unfinished game stands. Returns what to write down about it, or null when there is nothing to do yet.
function settle(t, g, who, now) {
  const arena = t.kind === 'arena', w = who.get(g.white_id), b = who.get(g.black_id);
  const end = (res, how, missed = []) => ({ set: { res, how, ended: now }, missed });
  if (g.gs === 'final') return end(g.w_res, g.reason === 'abandoned' ? 'left' : 'played');
  if (g.gs === 'pending' || g.gs === 'disputed') {
    if (g.pend == null) return { set: { pend: now }, missed: [] };
    if (g.gs === 'pending') return now - g.pend >= ONE_REPORT ? end(g.w_res || g.b_res, 'played') : null;   // the other one closed the page before telling
    return now - g.pend >= ARGUE ? end(arena ? NOBODY : DRAW, arena ? 'void' : 'argued') : null;   // until then the creator can decide
  }
  if (begun(g)) return now - Math.max(g.w_beat, g.b_beat) >= GONE ? end(NOBODY, arena ? 'void' : 'gone') : null;   // both walked away
  if (arena) {
    if (now >= t.ends) return end(NOBODY, 'void');
    if (now < g.due + (g.w_ready && g.b_ready ? 60e3 : 0)) return null;
    return end(NOBODY, 'void', [!g.w_ready && g.white_id, !g.b_ready && g.black_id].filter(Boolean));
  }
  const out = p => !p || p.gone > 0, here = (p, ready) => !out(p) && ready && now - p.seen < SEEN;
  if (out(w) || out(b)) return end(out(w) && out(b) ? NOBODY : out(w) ? '0-1' : '1-0', 'noshow');
  if (now < g.due) return null;
  const wh = here(w, g.w_ready), bh = here(b, g.b_ready);
  if (wh && bh) return now >= g.due + LINK_WAIT ? end(DRAW, 'link') : null;   // both are there but cannot reach each other
  return end(wh ? '1-0' : bh ? '0-1' : NOBODY, 'noshow', [!wh && g.white_id, !bh && g.black_id].filter(Boolean));
}

// What has to happen now. Returns null when that is nothing, otherwise
// { tour: changes, players: [[uid, changes]], games: [[gid, changes]], add: [{ round, white, black, due }], tell: [uid] }
export function plan(t, players, games, now, blocked, solves = []) {
  const out = { tour: {}, players: [], games: [], add: [], tell: new Set() }, all = players.filter(p => p.gone < 2).map(p => p.user_id);
  const finish = status => { Object.assign(out.tour, { status, ended: now }); all.forEach(u => out.tell.add(u)); };
  if (t.status === 'new') {
    if (t.starts == null) { if (now - t.created > 7 * DAY) finish('off'); }
    else if (now >= t.starts) {
      const n = players.filter(p => !p.gone).length;
      if (t.kind === 'puzzle') { if (!n || now - t.starts > RACE_LATE) finish('off'); else begin(out, t, players, now + RACE_LEAD); }
      else if (t.kind === 'arena') { if (now >= t.starts + t.mins * 60e3) finish('off'); else begin(out, t, players, t.starts); }
      else if (n < 2 || now - t.starts > 6 * 36e5) finish('off');
      else begin(out, t, players, now);
      if (out.tour.status === 'on') all.forEach(u => out.tell.add(u));
    }
  } else if (t.status === 'on' && t.kind === 'puzzle') {
    const in_ = players.filter(p => !p.gone), stopped = in_.length > 1 && in_.every(p => solves.some(s => s.user_id === p.user_id && s.done));   // nobody is left to wait for
    if (now >= t.ends + RACE_GRACE || stopped) finish(solves.some(s => s.solved + s.missed > 0) ? 'done' : 'off');
  } else if (t.status === 'on') {
    const who = new Map(players.map(p => [p.user_id, p])), open = games.filter(g => !g.res);
    let closed = 0;
    for (const g of open) {
      const s = settle(t, g, who, now); if (!s) continue;
      out.games.push([g.gid, s.set]);
      if (!s.set.res) continue;
      closed++; out.tell.add(g.white_id).add(g.black_id);
      for (const uid of [g.white_id, g.black_id]) {
        const p = who.get(uid); if (!p) continue;
        if (s.missed.includes(uid)) out.players.push([uid, t.kind === 'arena' ? { looking: 0 } : { missed: p.missed + 1, ...(p.missed >= 1 && !p.gone ? { gone: 1 } : {}) }]);
        else if (p.missed && !p.gone) out.players.push([uid, { missed: 0 }]);
      }
    }
    if (closed || out.players.length) return done(out);   // the table changed: what comes next is worked out from the new one
    if (t.kind === 'round') {
      if (!open.length) { if (t.round >= t.rounds) finish('done'); else nextRound(out, t, players, now); }
    } else if (now >= t.ends) { if (!open.length) finish(games.some(g => g.res && g.how !== 'void') ? 'done' : 'off'); }
    else {
      const busy = new Set(open.flatMap(g => [g.white_id, g.black_id]));
      const waiting = players.filter(p => !p.gone && p.looking && now - p.seen < SEEN && !busy.has(p.user_id));
      for (const [white, black] of waiting.length > 1 ? pairArena(waiting, standings(t, players, games), games, busy.size, now, blocked) : []) {
        out.add.push({ round: 0, white, black, due: now + ARENA_WAIT });
        for (const u of [white, black]) { out.players.push([u, { looking: 0 }]); out.tell.add(u); }
      }
    }
  }
  return done(out);
}
function done(o) {
  if (!Object.keys(o.tour).length && !o.players.length && !o.games.length && !o.add.length) return null;
  return { ...o, tell: [...o.tell] };
}
export function begin(out, t, players, at) {   // the schedule is made from who is there at that moment
  Object.assign(out.tour, { status: 'on', began: at });
  if (t.kind !== 'round') { out.tour.ends = at + t.mins * 60e3; return out; }
  const seats = players.filter(p => !p.gone).map(p => [Math.random(), p.user_id]).sort((a, b) => a[0] - b[0]);
  seats.forEach(([, uid], i) => out.players.push([uid, { seat: i + 1, missed: 0 }]));
  out.tour.rounds = schedule(seats.length, t.twice).length; out.tour.round = 0;
  return out;
}
function nextRound(out, t, players, now) {
  const seat = new Map(players.filter(p => p.seat).map(p => [p.seat - 1, p.user_id])), round = t.round + 1;
  out.tour.round = round;
  for (const [a, b] of schedule(seat.size, t.twice)[round - 1] || []) {
    out.add.push({ round, white: seat.get(a), black: seat.get(b), due: now + ROUND_WAIT });
    out.tell.add(seat.get(a)).add(seat.get(b));
  }
}
