import { $, NAMES, GLYPH, EXTRA, ARMS, BOTS, NO_MOUSE, cfg, setCfg, lsRead, net, HUMAN, mode, duel, home, over, ply, S, showOv, body, peek, flagFall, moveArena, setP } from './game.js';
import { DICE, HEAL, LOW, bestArena, choose, keyOf, oddsAll, oddsIn, themes } from './chess-brain.js';
import { oneGun } from './rules.js';
/* Blunderground: everything about a game of chess that chess-core.js doesn't know, because there a capture always works.
   The rules somebody picked, wounds that last, who killed whom, the clock, the list of moves next to the board, the choice of a promotion and of an arena. chess-brain.js: the bot's chess, in a worker.
   The board itself and the duels are in game.js. They import each other, so nothing at the top level here may use game.js.

   G is the game on the board. r: its rules, see RULES. hurt: {square: [health when it was hurt, at which ply]}, health from 0 to 1. kills: {square: how many it has beaten}
   log: the moves, {s: text, c: 'w' or 'b', f, t: squares, d: the duel, if there was one: {a, v: attacker and defender, w: 1 when the attacker won, s: seconds, h: health the winner had left, x: 1 for dice}}
   ck: {w, b} milliseconds left, or null. seen: how often each position was there, so the bot doesn't walk in circles */
const PLAIN = {w:0, c:'off', n:0};   // w: wounds last, c: the clock, n: 1 when both know the new rules (you choose promotions, the attacker picks the arena)
export const CLOCKS = {off:'No clock', '3+2':'3 minutes, 2 seconds a move', '5+3':'5 minutes, 3 seconds a move', '10+0':'10 minutes', '15+10':'15 minutes, 10 seconds a move', '30+0':'30 minutes'};
export const SIDES = {w:'White', b:'Black', any:'Surprise me'};
export const goodRules = o => o && typeof o === 'object' ? {w:o.w ? 1 : 0, c:Object.hasOwn(CLOCKS, o.c) ? o.c : 'off', n:1} : {...PLAIN};
export const myRules = () => ({w:cfg.wound ? 1 : 0, c:cfg.clock, n:1}), mySide = () => cfg.side === 'any' ? Math.random() < .5 ? 'w' : 'b' : cfg.side;
const blank = r => ({r, hurt:{}, kills:{}, log:[], seen:{}, ck:r.c === 'off' ? null : {w:+r.c.split('+')[0] * 60000, b:+r.c.split('+')[0] * 60000}});
export let G = blank({...PLAIN});
export function freshGame(r){ G = blank(goodRules(r)); dawdle = 0; paintGame(); }
export function plainGame(){ G = blank({...PLAIN}); paintGame(); }

/* ---------- keeping it: in this browser, and for an opponent who comes back ---------- */
export const pack = () => ({r:G.r, hurt:G.hurt, kills:G.kills, log:G.log.slice(-400), seen:G.seen, ck:G.ck && {w:Math.round(G.ck.w), b:Math.round(G.ck.b)}});
const num = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : d, sq = v => Number.isInteger(v) && v >= 0 && v < 64, piece = v => typeof v === 'string' && v.length === 1 && 'pnbrqk'.includes(v);
export function unpack(o){   // saved by an older version, or sent by somebody else: only what makes sense
  const r = o && o.r && o.r.n ? goodRules(o.r) : {...PLAIN}, g = blank(r); G = g; if (!o || typeof o !== 'object') return paintGame();
  for (const k in o.hurt || {}){ const v = o.hurt[k]; if (sq(+k) && Array.isArray(v)) g.hurt[k] = [num(v[0], 0, 1, 1), Math.round(num(v[1], 0, 5000, 0))]; } for (const k in o.kills || {}) if (sq(+k)) g.kills[k] = Math.round(num(o.kills[k], 0, 99, 0));
  if (Array.isArray(o.log)) for (const m of o.log.slice(-400)) if (m && typeof m.s === 'string' && sq(m.f) && sq(m.t)){ const e = {s:m.s.slice(0, 12), c:m.c === 'b' ? 'b' : 'w', f:m.f, t:m.t}, d = m.d; if (d && piece(d.a) && piece(d.v)) e.d = {a:d.a, v:d.v, w:d.w ? 1 : 0, s:num(d.s, 0, 99, 0), h:num(d.h, 0, 1, 0), x:d.x ? 1 : 0}; g.log.push(e); }
  if (o.seen && typeof o.seen === 'object') for (const k of Object.keys(o.seen).slice(-600)) if (/^[.a-zA-Z]{64}$/.test(k)) g.seen[k] = num(o.seen[k], 0, 99, 0);
  if (g.ck && o.ck) for (const c of ['w', 'b']) g.ck[c] = num(o.ck[c], 0, 36e5, g.ck[c]); paintGame();
}
export const sameClock = o => { if (G.ck && o && o.ck) for (const c of ['w', 'b']) G.ck[c] = Math.min(G.ck[c], num(o.ck[c], 0, 36e5, G.ck[c])); };   // coming back to an online game: whoever saw less time is right

/* ---------- wounds ----------
   Nothing is counted down: a square remembers the health its piece had and when, and how long ago that was says how much of it has healed. */
export function healthAt(i){ const h = G.r.w && G.hurt[i]; return h ? Math.min(1, Math.max(LOW, h[0]) + HEAL * (ply - h[1] >> 1)) : 1; }
export const victimSq = m => m.ep ? (m.from >> 3) * 8 + (m.to & 7) : m.to;
function carry(o, m){   // what belongs to a piece moves along with it
  const v = o[m.from]; delete o[m.from]; delete o[m.to]; if (m.ep) delete o[victimSq(m)]; if (v !== undefined) o[m.to] = v;
  if (m.castle){ const [a, b] = m.castle === 'K' ? [m.to + 1, m.to - 1] : [m.to - 2, m.to + 1]; if (o[a] !== undefined){ o[b] = o[a]; delete o[a]; } }
}
/* after a move, or a duel. s: the board before it, m: the move, d: {w, h, s, x} when it was fought over. Called before ply goes up */
export function wrote(s, m, d){
  const at = victimSq(m), won = !d || d.w, a = m.piece.toLowerCase(), t = won ? m.to : at;
  G.log.push({s:san(s, m, won), c:s.turn, f:m.from, t:m.to, ...(d && {d:{a, v:m.cap.toLowerCase(), w:d.w ? 1 : 0, s:Math.round(d.s * 10) / 10, h:Math.round(d.h * 100) / 100, x:d.x ? 1 : 0}})});
  if (won){ carry(G.hurt, m); carry(G.kills, m); } else { delete G.hurt[m.from]; delete G.kills[m.from]; }
  if (d){ G.kills[t] = (G.kills[t] || 0) + 1; if (G.r.w){ if (d.h < 1) G.hurt[t] = [d.h, ply]; else delete G.hurt[t]; } } if (won && m.promo) delete G.hurt[m.to];   // a crown comes with a doctor
}
export function noteSeen(s){ const k = keyOf(s.b); G.seen[k] = (G.seen[k] || 0) + 1; }
function san(s, m, won){   // the usual notation. A king can be attacked and taken here, so + only means that, and # that it fell
  if (m.castle) return m.castle === 'K' ? 'O-O' : 'O-O-O'; const t = m.piece.toUpperCase(), to = sqName(m.to); let x;
  if (t === 'P') x = (m.cap ? 'abcdefgh'[m.from & 7] + 'x' : '') + to + (m.promo && won ? '=' + m.promo.toUpperCase() : '');
  else { const l = genPseudo(s).filter(o => o.piece === m.piece && o.to === m.to && o.from !== m.from); let dis = ''; if (l.length) dis = !l.some(o => (o.from & 7) === (m.from & 7)) ? 'abcdefgh'[m.from & 7] : !l.some(o => o.from >> 3 === m.from >> 3) ? 8 - (m.from >> 3) + '' : sqName(m.from); x = t + dis + (m.cap ? 'x' : '') + to; }
  if (!won) return x; if (m.cap && m.cap.toLowerCase() === 'k') return x + '#'; const n = makeMove(s, m), k = kingSq(n.b, n.turn); return k >= 0 && att(n.b, k, s.turn) ? x + '+' : x;
}
export const diceOdds = (m, w = G.r.w) => {   // in percent, for whoever attacks. The wounded roll worse
  const a = (DICE[m.piece.toLowerCase()] + (m.even ? 0 : 1)) * (w ? healthAt(m.from) : 1), d = DICE[m.cap.toLowerCase()] * (w ? healthAt(victimSq(m)) : 1); return Math.max(2, Math.min(98, Math.round(100 * a / (a + d))));
};
export function diceHealth(m, roll, aw){   // what a duel by dice costs the winner: a close roll hurts more. The same on both computers
  const o = diceOdds(m), close = aw ? (o - roll) / o : (roll - o - 1) / Math.max(1, 99 - o); return Math.max(.1, healthAt(aw ? m.from : victimSq(m)) * (.35 + .6 * Math.max(0, Math.min(1, close))));
}
export function chanceText(m){   // for the line at the top while you point at something you could take
  const a = m.piece.toLowerCase(), d = m.cap.toLowerCase(); let p = diceOdds(m) / 100;
  if (!NO_MOUSE){ if (oneGun(cfg.rule) || cfg.rule === 'toss' || cfg.rule === 'rnd' || cfg.rule === 'one:any') return ''; p = oddsAll(a, d); if (G.r.w){ const l = Math.log(p / (1 - p)) + 2.6 * Math.log(healthAt(m.from) / healthAt(victimSq(m))); p = 1 / (1 + Math.exp(-l)); } }
  return NAMES[a] + ' against ' + NAMES[d].toLowerCase() + ': ' + (NO_MOUSE ? 'your odds are ' + Math.round(p * 100) + '%' : Math.round(p * 100) + '% between equally good shots');
}
export const woundText = i => { const h = healthAt(i); return h < 1 ? NAMES[S.b[i].toLowerCase()] + ', ' + Math.round(h * 100) + '% health' : ''; };
export const tapText = (ms, i) => ms.length ? 'Your odds: ' + ms.map(m => NAMES[m.cap.toLowerCase()].toLowerCase() + ' ' + diceOdds(m) + '%').join(', ') : woundText(i);   // on a phone, for every capture of the piece you tapped

/* ---------- the clock ----------
   Everybody's own computer counts their own time, so a slow connection costs nobody anything. It stands still in a duel. Somebody who sits on the button before or after one gets a while, and then it runs for them. */
let dawdle = 0, tickAt = 0, shown = ''; const PATIENT = 20000;
export const mine = () => G.ck ? Math.round(G.ck[HUMAN]) : undefined;
export function pressClock(c, left){   // c has moved. left: what the other computer says
  if (!G.ck) return; if (left !== undefined) G.ck[c] = num(left, 0, 36e5, G.ck[c]); else if (ply >= 2) G.ck[c] += +G.r.c.split('+')[1] * 1000;
}
export const theirClock = v => { if (G.ck && v !== undefined) G.ck[HUMAN === 'w' ? 'b' : 'w'] = num(v, 0, 36e5, 0); };
function tick(){
  const t = performance.now(), dt = t - tickAt; tickAt = t; if (!G.ck || over || home || (net && (net.grace || net.duel))) return void (dawdle = 0);
  let c = ''; if (mode === 'board'){ dawdle = 0; if (ply >= 2 && (net || (!document.hidden && setP.hidden))) c = S.turn; }   // the first move of each side is free, and against the bot it waits while you are away
  else if (net && duel && duel.m && !$('ov').hidden && (mode === 'intro' || mode === 'result')){ dawdle += dt; if (dawdle > PATIENT) c = HUMAN; } else dawdle = 0;
  if (c) G.ck[c] = Math.max(0, G.ck[c] - dt); if (dawdle > PATIENT) $('ovC').textContent = 'Your clock is running: ' + clockText(G.ck[HUMAN]); $('ovC').hidden = !(dawdle > PATIENT);
  paintClock(); if (c && G.ck[c] <= 0 && (c === HUMAN || !net)) flagFall(c);   // online your opponent says so themselves
}
export const clockText = ms => { const s = Math.max(0, ms) / 1000; if (s < 20) return s.toFixed(1); const w = Math.ceil(s); return Math.floor(w / 60) + ':' + String(w % 60).padStart(2, '0'); };

/* ---------- next to the board: the clocks and the moves ---------- */
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
const other = c => c === 'w' ? 'b' : 'w', foeName = () => net ? net.opp || 'Opponent' : (BOTS[cfg.bot].like ? 'The bot that keeps up' : BOTS[cfg.bot].name + ' bot');
function paintClock(){
  const run = !over && mode === 'board' && ply >= 2 ? S.turn : '', key = G.ck ? clockText(G.ck.w) + clockText(G.ck.b) + run + HUMAN + over : HUMAN + over; if (key === shown) return; shown = key;
  for (const [id, c] of [['cgFoe', other(HUMAN)], ['cgMe', HUMAN]]){ const e = $(id), b = e.lastElementChild; b.hidden = !G.ck; if (G.ck){ b.textContent = clockText(G.ck[c]); b.classList.toggle('low', G.ck[c] < 30000); } e.classList.toggle('run', run === c); }
}
const secs = s => s < 1 ? 'under a second' : Math.round(s) + (Math.round(s) === 1 ? ' second' : ' seconds');
function told(m){   // one capture, in a sentence
  const d = m.d, a = NAMES[d.a], v = NAMES[d.v].toLowerCase(); return a + (d.w ? ' beat ' : ' lost to ') + v + (d.x ? ' by dice' : d.s ? ' in ' + secs(d.s) : '') + '.' + (G.r.w && d.h < 1 ? ' The winner had ' + Math.round(d.h * 100) + '% health left.' : '');
}
function moveBtn(m){
  const b = el('button', null, m.c === HUMAN ? 'me' : 'foe'); b.type = 'button'; b.append(el('b', m.s)); if (m.d){ b.classList.add(m.d.w ? 'took' : 'fell'); b.append(el('small', (m.d.w ? '' : '\u2620 ') + GLYPH[m.d.w ? m.d.a : m.d.v] + '\uFE0E ' + (m.d.x ? 'dice' : m.d.s ? Math.max(1, Math.round(m.d.s)) + ' s' : ''))); b.title = told(m); b.setAttribute('aria-label', m.s + '. ' + told(m)); }
  const on = () => peek(m.f, m.t), off = () => peek(); b.onpointerenter = b.onfocus = on; b.onpointerleave = b.onblur = off; b.onclick = () => { if (m.d) $('cgT').textContent = told(m); on(); }; return b;
}
export function tallyNow(){ const l = G.log.filter(m => m.d), w = l.filter(m => (m.c === HUMAN) === !!m.d.w).length; return {n:l.length, w, l:l.length - w}; }
export function lastWords(){   // for the end of a game
  const t = tallyNow(); if (!t.n) return ''; let best = 0, who = ''; for (const k in G.kills){ const ch = S.b[k]; if (ch && G.kills[k] > best){ best = G.kills[k]; who = (colorOf(ch) === HUMAN ? 'your ' : 'their ') + NAMES[ch.toLowerCase()].toLowerCase(); } }
  const f = G.log.filter(m => m.d && !m.d.x && m.d.s).sort((a, b) => a.d.s - b.d.s)[0]; return '\nYou won ' + t.w + ' of ' + t.n + (t.n === 1 ? ' duel.' : ' duels.') + (best > 1 ? ' Deadliest piece alive: ' + who + ', ' + best + ' kills.' : '') + (f && t.n > 1 ? ' Fastest kill: ' + secs(f.d.s) + '.' : '');
}
export function paintGame(){
  const P = $('cg'), L = $('cgL'), t = tallyNow(); shown = ''; P.hidden = !G.log.length && !G.ck; document.body.classList.toggle('hasCg', !P.hidden); L.textContent = '';
  for (const [id, c, n] of [['cgFoe', other(HUMAN), foeName()], ['cgMe', HUMAN, 'You']]){ const e = $(id); e.firstElementChild.className = 'dot ' + c; e.children[1].textContent = n; }
  for (let i = 0; i < G.log.length;){ const li = el('li'), w = G.log[i].c === 'w' ? G.log[i++] : null, b = G.log[i] && G.log[i].c === 'b' ? G.log[i++] : null; li.append(el('i', L.children.length + 1), w ? moveBtn(w) : el('span'), b ? moveBtn(b) : el('span')); L.append(li); }
  $('cgT').textContent = t.n ? 'Duels: you ' + t.w + ', ' + (net ? 'them ' : 'the bot ') + t.l : 'Nobody has died yet.'; $('cgR').textContent = G.r.w ? 'Wounds last' : ''; $('cgMore').textContent = G.log.length ? 'Moves (' + Math.ceil(G.log.length / 2) + ')' : 'Moves'; L.scrollTop = 1e6; paintClock();
}

/* ---------- promotion: what the pawn becomes ---------- */
let proDone = null, proBack = null;
export function askPromo(ms, done){   // ms: the same move, once for every piece it could become
  const cap = ms[0].cap, box = $('proL'); proDone = done; proBack = document.activeElement; box.textContent = ''; $('proP').textContent = (cap ? 'First it has to beat the ' + NAMES[cap.toLowerCase()].toLowerCase() + ', still as a pawn. Then it becomes this.' : 'From now on it fights as this.') + (G.r.w ? ' It starts at full health.' : '');
  for (const t of 'qnrb'){ const m = ms.find(x => x.promo === t); if (!m) continue; const b = el('button'), s = el('span'); b.type = 'button'; s.append(el('b', NAMES[t]), el('small', body(t)), el('small', NO_MOUSE ? 'Dice strength ' + DICE[t] : ARMS[t].map(g => g.gun).join(' or '))); b.append(el('i', GLYPH[t] + '\uFE0E'), s); b.onclick = () => { closePromo(); done(m); }; box.append(b); }
  $('pro').hidden = false; box.firstElementChild.focus({preventScroll:true});
}
export function closePromo(){ if ($('pro').hidden) return false; $('pro').hidden = true; proDone = null; if (proBack && proBack.isConnected) proBack.focus({preventScroll:true}); return true; }

/* ---------- the arena: whoever attacks picks it ---------- */
export function arenaRow(){   // on the card before a duel, for the attacker
  const box = $('ovA'), row = $('ovAL'), m = duel && duel.m; box.hidden = true; if (NO_MOUSE || mode !== 'intro' || !m || !duel.humanAtt || !G.r.n || (net && net.v < 14)) return;
  const a = m.piece.toLowerCase(), d = m.cap.toLowerCase(), num_ = a !== d && (duel.w === 'all' || duel.w === 'guns' || !duel.w), top = num_ ? Math.max(...themes.map(t => oddsIn(t, a, d))) : 0; box.hidden = false; row.textContent = '';
  $('ovAT').textContent = 'You attack, so you pick the place.' + (num_ ? ' The number is how often a ' + NAMES[a].toLowerCase() + ' beats a ' + NAMES[d].toLowerCase() + ' there, between equally good shots.' : '');
  for (const k in EXTRA){ const b = el('button', null, num_ && oddsIn(k, a, d) === top ? 'best' : ''); b.type = 'button'; b.dataset.k = k; b.append(el('b', EXTRA[k])); if (num_ && themes.includes(k)) b.append(el('small', Math.round(oddsIn(k, a, d) * 100) + '%')); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === duel.theme); b.onclick = () => { moveArena(k); const n = row.querySelector('[data-k=' + k + ']'); if (n) n.focus({preventScroll:true}); }; row.append(b); }
}
const lvl = () => BOTS[cfg.bot].like || cfg.bot;   // the bot that keeps up with you is like one of the others
const SURE = {easy:0, normal:.5, hard:.8, nightmare:1};
export const botArena = m => cfg.arena !== 'any' ? cfg.arena : bestArena(m.piece.toLowerCase(), m.cap.toLowerCase(), SURE[lvl()]);

/* ---------- the bot thinks ---------- */
const THINK = {easy:{depth:1, noise:.16, q:1}, normal:{depth:2, noise:.05, q:2}, hard:{depth:4, q:3, ms:700}, nightmare:{depth:12, q:4, ms:1400}};
let worker = null, broken = false, asked = 0; const waiting = new Map();
function botWants(){   // what it needs to know about the duels: which weapons, which arena, and how you two have been doing in this game
  const t = tallyNow(), r = cfg.rule; return {...(THINK[lvl()] || THINK.normal), dice:NO_MOUSE, same:r.startsWith('one:'), half:r === 'toss' || r === 'rnd', pick:!!G.r.n, arena:cfg.arena === 'any' ? '' : cfg.arena, wounds:!!G.r.w, seen:G.seen, eager:.08, skill:NO_MOUSE ? 0 : Math.max(-1.1, Math.min(1.1, (lvl() === 'easy' ? -.5 : 0) + Math.log((t.l + 2.5) / (t.w + 2.5))))};
}
export function botThinks(){   // a promise of {from, to, promo}
  const q = {id:++asked, s:{b:S.b, turn:S.turn, ep:S.ep, c:S.c}, hurt:Object.fromEntries(Object.keys(G.hurt).map(k => [k, G.r.w ? G.hurt[k] : [1, 0]])), ply, o:botWants()}, here = () => { try { return choose(q.s, q.hurt, q.ply, {...q.o, ms:Math.min(q.o.ms || 400, 400)}); } catch (e){ console.error(e); return null; } };
  if (!worker && !broken) try { worker = new Worker(new URL('./chess-brain.js', import.meta.url), {type:'module'}); worker.onmessage = e => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); if (f) f(e.data.m); }; worker.onerror = () => { broken = true; worker = null; for (const f of waiting.values()) f(undefined); waiting.clear(); }; } catch (e){ broken = true; }
  if (broken) return Promise.resolve(here());   // an older browser: it thinks right here, a little shorter
  return new Promise(done => { const t = setTimeout(() => { waiting.delete(q.id); done(here()); }, 6000); waiting.set(q.id, m => { clearTimeout(t); done(m || here()); }); worker.postMessage(q); });
}

/* ---------- the choices before a game, on the card of Chess and in the online window ---------- */
export function fillGame(side, clock, wound){   // three controls that all remember the same thing
  for (const k in SIDES) side.add(new Option(SIDES[k], k)); for (const k in CLOCKS) clock.add(new Option(CLOCKS[k], k));
  side.onchange = () => setCfg({side:side.value}); clock.onchange = () => setCfg({clock:clock.value}); wound.onchange = () => setCfg({wound:wound.checked});
}
export function showGame(side, clock, wound){ side.value = cfg.side; clock.value = cfg.clock; wound.checked = cfg.wound; }
export function chessGameReady(){
  fillGame($('chsS'), $('chsC'), $('chsH')); fillGame($('nvS'), $('nvC'), $('nvH')); setInterval(tick, 100); tickAt = performance.now();
  $('proNo').onclick = closePromo; $('pro').addEventListener('pointerdown', e => { if (e.target === $('pro')) closePromo(); }); addEventListener('keydown', e => { if (e.code === 'Escape' && closePromo()) e.stopImmediatePropagation(); }, true);
  $('cgMore').onclick = () => { const o = $('cg').classList.toggle('open'); $('cgMore').setAttribute('aria-expanded', o); $('cgL').scrollTop = 1e6; };
}
