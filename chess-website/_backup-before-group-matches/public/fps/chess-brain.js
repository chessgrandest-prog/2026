import { ODDS } from './chess-odds.js';
/* Blunderground: how the bot plays chess when every capture is a fight that can go wrong.
   A capture is a gamble here: with chance p the piece takes, otherwise it is gone and the other one stays where it is. So the search looks at both ends of every capture and weighs them.
   There are no checks: a king may be attacked, and it may be captured, which ends the game.
   All values are between -1 (lost) and 1 (won), so a bot that is ahead doesn't gamble and one that is behind does.
   Runs in a worker of its own (chess-game.js starts it), so the board doesn't freeze while it thinks. Nothing here touches the page. */
const T = '.pnbrqk', VAL = [0, 100, 320, 330, 500, 900, 0], WHO = 'pnbrqk';
export const HEAL = .12, LOW = .4;   // wounds that last: what a piece gets back every turn, and what it has at least when a duel starts. Shares of its full health
export const DICE = {p:2, n:3, b:3, r:4, q:5, k:4};   // without a mouse: how good each piece is in a fight. Whoever starts it gets one point extra
const HP = 2.6;   // how much health decides. From fights between wounded bots (HURT=1 node odds.cjs)
const logit = p => { p = Math.max(.03, Math.min(.97, p)); return Math.log(p / (1 - p)); }, sig = x => 1 / (1 + Math.exp(-x));
export const themes = Object.keys(ODDS);
export const oddsIn = (theme, a, d) => ODDS[theme][WHO.indexOf(a)][WHO.indexOf(d)] / 100;
export const oddsAll = (a, d) => themes.reduce((s, t) => s + oddsIn(t, a, d), 0) / themes.length;
/* o: how the duels go. dice: no mouse. same: everybody has the same gun, so mostly health counts. half: throwables or a secret rule, where little is known
   skill: how much better the bot fights than you, 0 is equal     pick: whoever attacks chooses the arena */
const HEALTH = {p:90, n:95, b:75, r:150, q:105, k:130};
export function chances(o, bot){   // tables of logits: [who attacks: 0 the bot, 1 you][attacker][defender]
  return [0, 1].map(who => Array.from({length:7}, (_, a) => Float64Array.from({length:7}, (_, d) => {
    if (!a || !d) return 0; const A = T[a], D = T[d]; if (o.dice) return Math.log((DICE[A] + 1) / DICE[D]);
    let l = o.same ? 1.6 * Math.log(HEALTH[A] / HEALTH[D]) : logit(o.pick && !o.arena ? Math.max(...themes.map(t => oddsIn(t, A, D))) * (who ? .5 : .8) + oddsAll(A, D) * (who ? .5 : .2) : o.arena && ODDS[o.arena] ? oddsIn(o.arena, A, D) : oddsAll(A, D));   // you may not know which arena is best
    if (o.half) l *= .4; return l + (who ? -1 : 1) * (o.skill || 0);
  })));
}

/* ---------- the board: one per ply, copied instead of undone ---------- */
const MAXD = 40, POS = Array.from({length:MAXD}, () => ({b:new Int8Array(64), h:new Float32Array(64), n:new Int16Array(64), t:1, ep:-1, c:0}));   // h: health when it was last hurt, n: and at which ply. t: 1 white, -1 black
function copy(to, p){ to.b.set(p.b); if (wounds){ to.h.set(p.h); to.n.set(p.n); } to.t = p.t; to.ep = p.ep; to.c = p.c; }
let wounds = false, base = 0, tab = null, botT = 1, kh = HP, nodes = 0, stop = 0, killers = [];
const NN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]], KK = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]], RAYS = {3:KK.filter(([a, b]) => a && b), 4:KK.filter(([a, b]) => !a || !b), 5:KK};
const jump = l => Array.from({length:64}, (_, i) => l.map(([r, c]) => [(i >> 3) + r, (i & 7) + c]).filter(([r, c]) => r >= 0 && r < 8 && c >= 0 && c < 8).map(([r, c]) => r * 8 + c)), NJ = jump(NN), KJ = jump(KK);
const RAY = {}; for (const k in RAYS) RAY[k] = Array.from({length:64}, (_, i) => RAYS[k].map(([r, c]) => { const o = []; let y = (i >> 3) + r, x = (i & 7) + c; while (y >= 0 && y < 8 && x >= 0 && x < 8){ o.push(y * 8 + x); y += r; x += c; } return o; }).filter(l => l.length));
// a move is one number: from, to, what it becomes, and what it takes
const mv = (f, t, promo, cap) => f | t << 6 | promo << 12 | cap << 15;
function gen(p, caps, out){
  const b = p.b, me = p.t; out.length = 0;
  for (let i = 0; i < 64; i++){
    const q = b[i] * me; if (q <= 0) continue;
    if (q === 1){
      const up = me > 0 ? -8 : 8, f = i + up, last = me > 0 ? f < 8 : f > 55; if (f < 0 || f > 63) continue;
      if (!b[f]){ if (last){ out.push(mv(i, f, 5, 0)); if (!caps) out.push(mv(i, f, 2, 0)); } else if (!caps){ out.push(mv(i, f, 0, 0)); if ((me > 0 ? i > 47 : i < 16) && !b[f + up]) out.push(mv(i, f + up, 0, 0)); } }
      const c = i & 7; for (const t of [c > 0 ? f - 1 : -1, c < 7 ? f + 1 : -1]){ if (t < 0) continue; const v = -b[t] * me; if (v > 0) out.push(mv(i, t, last ? 5 : 0, v)); else if (t === p.ep && !b[t]) out.push(mv(i, t, 0, 1)); }
    } else if (q === 2 || q === 6){ for (const t of (q === 2 ? NJ : KJ)[i]){ const v = b[t] * me; if (!v){ if (!caps) out.push(mv(i, t, 0, 0)); } else if (v < 0) out.push(mv(i, t, 0, -v)); } }
    else for (const ray of RAY[q][i]) for (const t of ray){ const v = b[t] * me; if (!v){ if (!caps) out.push(mv(i, t, 0, 0)); } else { if (v < 0) out.push(mv(i, t, 0, -v)); break; } }
  }
  if (!caps && p.c){
    if (me > 0 && b[60] === 6){ if (p.c & 1 && !b[61] && !b[62] && b[63] === 4 && !hit(b, 60, -1) && !hit(b, 61, -1) && !hit(b, 62, -1)) out.push(mv(60, 62, 7, 0)); if (p.c & 2 && !b[59] && !b[58] && !b[57] && b[56] === 4 && !hit(b, 60, -1) && !hit(b, 59, -1) && !hit(b, 58, -1)) out.push(mv(60, 58, 7, 0)); }
    if (me < 0 && b[4] === -6){ if (p.c & 4 && !b[5] && !b[6] && b[7] === -4 && !hit(b, 4, 1) && !hit(b, 5, 1) && !hit(b, 6, 1)) out.push(mv(4, 6, 7, 0)); if (p.c & 8 && !b[3] && !b[2] && !b[1] && b[0] === -4 && !hit(b, 4, 1) && !hit(b, 3, 1) && !hit(b, 2, 1)) out.push(mv(4, 2, 7, 0)); }
  }
  return out;
}
function hit(b, i, by){   // is square i attacked by that side
  const c = i & 7, r = i + (by > 0 ? 8 : -8); if (r >= 0 && r < 64 && ((c > 0 && b[r - 1] === by) || (c < 7 && b[r + 1] === by))) return true;
  for (const t of NJ[i]) if (b[t] === 2 * by) return true; for (const t of KJ[i]) if (b[t] === 6 * by) return true;
  for (const k of [3, 4]) for (const ray of RAY[k][i]) for (const t of ray){ const q = b[t] * by; if (!b[t]) continue; if (q === k || q === 5) return true; break; } return false;
}
const now = (p, i, ply) => { const h = p.h[i]; return h >= 1 ? 1 : Math.min(1, h + HEAL * (ply - p.n[i] >> 1)); };   // its health at this ply
function make(p, q, m, ply, left){   // left: the health the winner of the duel has now
  copy(q, p); const f = m & 63, t = m >> 6 & 63, pr = m >> 12 & 7, b = q.b, k = b[f], a = k * p.t; b[f] = 0; b[t] = pr && pr < 7 ? pr * p.t : k;
  if (wounds){ if (pr && pr < 7) q.h[t] = 1; else if (left !== undefined){ q.h[t] = left; q.n[t] = ply; } else { q.h[t] = p.h[f]; q.n[t] = p.n[f]; } q.h[f] = 1; }
  if (a === 1 && t === p.ep) b[t + (p.t > 0 ? 8 : -8)] = 0;
  q.ep = a === 1 && Math.abs(t - f) === 16 ? (t + f) / 2 : -1;
  if (pr === 7){ const r = t > f ? t + 1 : t - 2, s = t > f ? t - 1 : t + 1; b[s] = b[r]; b[r] = 0; if (wounds){ q.h[s] = p.h[r]; q.n[s] = p.n[r]; q.h[r] = 1; } }
  if (p.c){ if (a === 6) q.c &= p.t > 0 ? ~3 : ~12; for (const s of [f, t]){ if (s === 63) q.c &= ~1; else if (s === 56) q.c &= ~2; else if (s === 7) q.c &= ~4; else if (s === 0) q.c &= ~8; } }
  q.t = -p.t;
}
function fail(p, q, m, ply, left){   // the attacker fell
  copy(q, p); const f = m & 63, t = m >> 6 & 63; q.b[f] = 0; if (wounds){ q.h[f] = 1; const d = p.b[t] ? t : t + (p.t > 0 ? 8 : -8); q.h[d] = left; q.n[d] = ply; } q.ep = -1; q.t = -p.t;
  if (p.c) for (const s of [f]){ if (s === 63) q.c &= ~1; else if (s === 56) q.c &= ~2; else if (s === 7) q.c &= ~4; else if (s === 0) q.c &= ~8; else if (s === 60) q.c &= ~3; else if (s === 4) q.c &= ~12; }
}
function winP(p, m, ply){   // the chance that this capture works
  const f = m & 63, t = m >> 6 & 63; let l = tab[p.t === botT ? 0 : 1][p.b[f] * p.t][m >> 15];
  if (wounds){ const d = p.b[t] ? t : t + (p.t > 0 ? 8 : -8); l += kh * Math.log(Math.max(LOW, now(p, f, ply)) / Math.max(LOW, now(p, d, ply))); } return Math.max(.02, Math.min(.98, sig(l)));
}

/* ---------- what a position is worth ---------- */
const MID = i => Math.min(i & 7, 7 - (i & 7)) + Math.min(i >> 3, 7 - (i >> 3)), PLACE = Array.from({length:7}, () => new Int16Array(64));
for (let i = 0; i < 64; i++){ const up = 6 - (i >> 3), c = Math.min(i & 7, 7 - (i & 7)), m = MID(i); PLACE[1][i] = up <= 0 ? 0 : [0, 2, 10 + c * 4, 18 + c * 5, 40, 90, 0][up] - (up < 2 && c === 3 ? 12 : 0); PLACE[2][i] = m * 11 - 42 - (up < 0 ? 10 : 0); PLACE[3][i] = m * 5 - 14 - (up < 0 ? 14 : 0); PLACE[4][i] = up === 5 ? 18 : c * 2; PLACE[5][i] = m * 2 - 4; PLACE[6][i] = up < 0 ? (c === 1 ? 34 : c === 0 ? 24 : c === 2 ? 6 : 0) : -14 - up * 14; }
function worth(p, ply){   // for whoever is to move
  const b = p.b; let s = 0, big = 0;
  for (let i = 0; i < 64; i++){ const k = b[i]; if (!k) continue; const a = k > 0 ? k : -k; let v = VAL[a] + (a === 6 ? 0 : PLACE[a][k > 0 ? i : i ^ 56]); if (a > 1 && a < 6) big += VAL[a]; if (wounds && p.h[i] < 1 && a !== 1) v -= (VAL[a] || 500) * .09 * (1 - now(p, i, ply)); s += k > 0 ? v : -v; }
  for (let i = 0; i < 64; i++){ const k = b[i]; if (k === 6 || k === -6){ const v = big > 2400 ? PLACE[6][k > 0 ? i : i ^ 56] : MID(i) * 8 - 20; s += k > 0 ? v : -v; } }
  return s * p.t;
}
const use = s => Math.tanh(s / 750) * .92;

/* ---------- the search ---------- */
const LISTS = Array.from({length:MAXD}, () => []), LEFT = p => Math.max(LOW, .22 + .22 * p);   // LEFT: how healthy the winner usually comes out of it
const gain = (p, m, w) => { const a = p.b[m & 63] * p.t, v = m >> 15; return w * (v === 6 ? 2600 : VAL[v]) - (1 - w) * (a === 6 ? 2600 : VAL[a]); };
function gamble(p, d, m, depth, alpha, beta, q){   // a capture: both ends, weighed. With bounds, so a hopeless one is dropped after the first half
  const ply = base + d, w = winP(p, m, ply), end = 1 - (d + 1) * .004, a6 = p.b[m & 63] * p.t === 6, k6 = m >> 15 === 6; let yes;
  const lo = Math.max(-1, (alpha - (1 - w)) / w), hi = Math.min(1, (beta + (1 - w)) / w);
  if (k6) yes = end; else { if (lo >= 1) return alpha; make(p, POS[d + 1], m, ply, wounds ? Math.max(LEFT(w) * Math.max(LOW, now(p, m & 63, ply)), .1) : undefined); yes = -search(d + 1, depth - 1, -hi, -lo, q); if (yes <= lo && lo > -1) return w * yes + (1 - w); if (yes >= hi && hi < 1) return w * yes - (1 - w); }
  if (a6) return w * yes - (1 - w) * end;
  const lo2 = Math.max(-1, (alpha - w * yes) / (1 - w)), hi2 = Math.min(1, (beta - w * yes) / (1 - w)); if (lo2 >= 1) return w * yes + (1 - w); if (hi2 <= -1) return w * yes - (1 - w);
  fail(p, POS[d + 1], m, ply, wounds ? LEFT(1 - w) : 1); return w * yes - (1 - w) * search(d + 1, depth - 1, -hi2, -lo2, q);
}
function search(d, depth, alpha, beta, q){   // q: how many captures it still looks at when the depth is used up
  if ((++nodes & 1023) === 0 && performance.now() > stop) throw STOP;
  const p = POS[d], ply = base + d, quiet = depth <= 0; let best = -2;
  if (quiet){ best = use(worth(p, ply)); if (q <= 0 || best >= beta || d > MAXD - 3) return best; if (best > alpha) alpha = best; q--; }
  const l = gen(p, quiet, LISTS[d]); if (!l.length) return quiet ? best : 0;
  const o = l.map(m => { const v = m >> 15; if (v){ const g = gain(p, m, winP(p, m, ply)); return g > 0 ? 1000 + g : quiet && v !== 6 ? -1e9 : g; } if ((m >> 12 & 7) === 5) return 1500; if (m === killers[d]) return 900; const a = p.b[m & 63] * p.t; return PLACE[a][p.t > 0 ? m >> 6 & 63 : m >> 6 & 63 ^ 56] - PLACE[a][p.t > 0 ? m & 63 : m & 63 ^ 56]; });
  const n = l.length;
  for (let i = 0; i < n; i++){
    let k = i; for (let j = i + 1; j < n; j++) if (o[j] > o[k]) k = j; if (o[k] <= -1e9) break; const m = l[k]; l[k] = l[i]; o[k] = o[i]; l[i] = m;
    let v; if (m >> 15) v = gamble(p, d, m, depth, alpha, beta, q);
    else { make(p, POS[d + 1], m, ply); const cut = !quiet && depth > 2 && i > 7 ? 1 : 0; v = -search(d + 1, depth - 1 - cut, -beta, -alpha, q); if (cut && v > alpha) v = -search(d + 1, depth - 1, -beta, -alpha, q); }
    if (v > best){ best = v; if (v > alpha){ alpha = v; if (v >= beta){ if (!(m >> 15)) killers[d] = m; break; } } }
  }
  return best;
}
const STOP = {stop:true};

/* s: {b: 64 letters, turn, ep, c}, hurt: {square: [health, ply]}, ply: how far the game is
   o: {depth, ms, noise, q} how hard it thinks, plus what chances() wants, wounds, seen: positions that were on the board before, and eager: how much it likes a fight for its own sake, because a careful bot is a boring one */
export const keyOf = b => b.map(x => x || '.').join('');
export function choose(s, hurt, ply, o){
  const p = POS[0]; p.t = botT = s.turn === 'w' ? 1 : -1; p.ep = s.ep; p.c = s.c; base = ply; wounds = !!o.wounds; kh = o.dice ? 1 : HP; tab = chances(o); killers = []; nodes = 0;
  for (let i = 0; i < 64; i++){ const x = s.b[i], k = x ? T.indexOf(x.toLowerCase()) : 0; p.b[i] = x && x === x.toLowerCase() ? -k : k; const h = hurt && hurt[i]; p.h[i] = h ? h[0] : 1; p.n[i] = h ? h[1] : 0; }
  stop = performance.now() + (o.ms || 500); let root = gen(p, false, []).filter(m => (m >> 12 & 7) !== 2 || p.b[m & 63] * p.t === 1).map(m => ({m, v:0, r:Math.random()})); if (!root.length) return null; root.sort((a, b) => a.r - b.r);
  const noise = o.noise || .012, eager = o.eager || 0, seen = o.seen || {}; let done = root;
  for (const r of root){ make(p, POS[1], r.m, ply, 1); r.k = Math.min(3, seen[keyOf([...POS[1].b].map(k => k ? k > 0 ? T[k].toUpperCase() : T[-k] : ''))] || 0) * .05; r.n = Math.random() * noise + ((r.m >> 12 & 7) === 5 ? .03 : 0) + (r.m >> 15 ? eager : 0); }   // going back and forth gets boring
  for (let depth = 1; depth <= (o.depth || 3); depth++){
    let best = -9; const now_ = [];
    try { for (const r of root){ const lo = Math.max(-1, best - noise - eager - .04); let v; if (r.m >> 15) v = gamble(p, 0, r.m, depth, lo, 1, o.q ?? 3); else { make(p, POS[1], r.m, ply); v = -search(1, depth - 1, -1, -lo, o.q ?? 3); } const w = v + r.n - (r.m >> 15 ? 0 : r.k); if (w > best) best = w; now_.push({...r, v, w}); } }
    catch (e){ if (e !== STOP) throw e; if (now_.length < 2) break; for (const r of now_) r.w -= 0; const b0 = now_[0]; if (now_.some(r => r.w > b0.w + .02)) done = [...now_].sort((a, b) => b.w - a.w); break; }   // the best one of last time was looked at first, so half a round still says something
    root = done = now_.sort((a, b) => b.w - a.w); if (Math.abs(best) > .97) break;
  }
  const r = done[0], m = r.m, pr = m >> 12 & 7; return {from:m & 63, to:m >> 6 & 63, promo:pr && pr < 7 ? T[pr] : '', v:r.v, nodes, p:m >> 15 ? winP(p, m, ply) : null};
}
export function bestArena(a, d, sure = 1){   // where a wants to fight d. sure: how well it knows
  return themes.map(t => [oddsIn(t, a, d) + (1 - sure) * Math.random() * .6, t]).sort((x, y) => y[0] - x[0])[0][1];
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = e => { const q = e.data; let m = null; try { m = choose(q.s, q.hurt, q.ply, q.o); } catch (err){ console.error(err); } self.postMessage({id:q.id, m}); };
