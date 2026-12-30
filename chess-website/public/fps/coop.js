import { aiming } from './scope.js';
import { PROMOTE, WARN, NEW, LEARN, TWISTS, TWIST_PTS, SORTS, waveOf, crowdOf, spotNear, makeFoe, hop, warn, soak, act, look, stepSoon, burst, setBlow, show, twistOn, nameOf, pushed } from './foes.js';
import { PERKS, perk, drawPerks, rollDice, rerolls, slower, showPerks, hidePerks, boost, onHit, onKill, onWound, saved, safe, step, lured, newWorld, freshOwn, own1, own2, ownKill, bend, butter, setWorld, showPerk, pets } from './perks.js';
import { arms } from './rules.js'; import { TOSS } from './arms.js';
import { grow } from './swap.js'; import { howYouDied } from './hud.js';
import { $, V3, clamp, NAMES, A, T, player, duel, sfx, HUMAN, MAT, remoteUpdate, ouch, spark, breakUp, setBoss, sees, announcer, lsRead, lsWrite } from './game.js';
import { counted } from './rigs.js'; import { jobKill } from './jobs.js';
import { knock as shoved, flagsOf, takeFlags } from './moves.js'; import { powers, hunted } from './mods.js';
import { fit, plan, ahead, endCard, clock } from './survival.js'; import { bang } from './gadgets.js'; import { xray } from './streaks.js';
import { room, ME, all, feed, say, rows, num, finish, rise, down, shield, tallyKill } from './ffa.js';
/* Blunderground, Survival with friends: the waves of foes.js and the upgrades of perks.js against up to four players. The rooms, the lobby and the players come from ffa.js.

   The host's computer moves the pawns, and keeps their health, everybody's health and the score. Players say what they hit.
   host to guests:  en: an enemy appears   ex: one is gone   cw: a wave starts or is over   cb: the break gets shorter   down: a player is down
                    cg: what somebody picked   cs: a line for everybody   cf: something to see, or a push. m: see show() in foes.js and showPerk() in perks.js
                    and with the positions in ffa.js: e, where the enemies are, and o, the score, how many are left and the combo
   guests to host:  hit with e: I hit this enemy   perk: the upgrade I took
   The bosses, twists and what comes next follow from the seed of the match, so every computer knows them by itself (plan() in survival.js).
   Whoever goes down watches until the wave is over. Everybody picks their own upgrades. The host remembers them too, because health lives there.
   These scores stay in this browser (chessfile.fpscoop): the leaderboard is for people who are alone with their pawns. */
const PAUSE = 22, KEY = 'chessfile.fpscoop', MORE = .65, TOUGH = .6;   // PAUSE: seconds between two waves, or less when everybody has chosen. MORE: how many more pawns for every extra player. TOUGH: how much more health for the big one
let C = null, W = null;
const seats = () => room().seats, inside = () => seats().filter(s => s && s.in), living = () => seats().filter(s => s && !s.dead && s.f), r1 = v => Math.round(v * 100) / 100;
export const enemies = () => C ? C.list : [];
export const coopWave = () => C ? C.wave : 0, coopScore = () => C ? C.score : 0, coopOn = () => !!C && C.on;
export const coopTitle = () => !C || !C.wave ? 'Get ready' : 'Wave ' + C.wave + (C.on && C.tw ? ', ' + TWISTS[C.tw].name.toLowerCase() : '') + (C.on && C.left ? ', ' + C.left + ' left' : '');
export function coopStart(){   // everybody, right after the arena is there
  C = {list:[], wave:0, on:false, tw:'', queue:[], brk:4, score:0, kills:0, combo:0, comboT:0, spawnT:0, taken:{}, offer:null, rolls:0, ids:0, clean:true, shown:-1, left:0, seen:0, secs:0, plan:plan(room().M.seed | 0, duel.w)}; for (const s of seats()) if (s){ s.perks = {}; s.gone = {}; s.took = 0; } freshOwn(); const host = !!room().host;
  setWorld(W = newWorld({list:C.list, wave:0, twist:'', real:host, up:() => living().map(s => s.f), on:() => !!C && C.on, over:() => !C || duel.over, seat:p => p.seat, of:i => seats()[i] && seats()[i].f, white:() => HUMAN === 'w', bite:bitten, add:(s, at) => appear(s, at),
    hit:(f, d, by, head) => hit(f, d, by ? by.seat : -1, head, 5), own:(f, d) => coopStrike(player, f, d, false, 4), tell:m => { if (host) all({t:'cf', m}); }, say:(a, b) => { say(a, b, 2.2); if (host) all({t:'cs', a, b}); }, spent:(p, id) => { const s = seats()[p.seat]; if (s){ s.gone = s.gone || {}; s.gone[id] = (s.gone[id] || 0) + 1; } },
    blow:(x, z, r) => bang(V3(x, .4, z), r), paint:f => f.mesh.traverse(q => { if (q.isMesh && !q.userData.gun && q !== f.mf) q.material = MAT[HUMAN === 'w' ? 'w' : 'b']; })})); setBlow(W.blow);
}
/* ---------- the host left, and somebody else goes on. See takeover.js ---------- */
export function coopTakeOver(){   // this computer moves the pawns from now on. It knows them all, except those that were still waiting outside
  if (!C) return; W.real = true; C.ids = Math.max(C.ids, 0, ...C.list.map(f => f.id)) + 500; for (const f of C.list){ f.net = f.prey = null; f.hp = Math.max(1, f.hp); }
  if (C.on){ const n = C.fresh ? 99 : clamp(C.left - C.list.length, 0, 99), boss = C.wave % 5 === 0 && C.bossGone !== C.wave && !C.list.some(f => f.sort === 'boss'), q = waveOf(C.wave, 1 + MORE * (inside().length - 1), Math.random, C.tw).filter(k => k !== 'boss').slice(0, Math.max(0, n - (boss ? 1 : 0))); C.queue = boss ? ['boss', ...q] : q; C.spawnT = 2; C.left = C.list.length + C.queue.length; C.clean = false; }
  again();
}
const again = () => { const R = room(), l = C.last; if (!l || l.w !== C.wave || !ME().f) return; if (!R.host) R.c.send({t:'perk', id:l.id}); else if ((ME().took || 0) < C.wave) coopPerk(R.me, l.id); };   // what you took last may have got lost on the way
export function coopFrom(m){   // guest: the new host counts it all out again, so nothing is there twice or missing
  if (!C) return; for (const f of [...C.list]) away(f); if (m.w !== C.wave || !!m.on !== C.on) wave({w:m.w, on:m.on, b:m.b, p:0}); C.brk = num(m.b, 0, 60); again();
}
export function onlyPerks(o){ const r = {}; if (o && typeof o === 'object') for (const p of PERKS) if (Object.hasOwn(o, p.id)){ const n = num(o[p.id], 0, p.max) | 0; if (n) r[p.id] = n; } return r; }   // of a list that came over the line
export const goneNow = () => seats().map(s => s && s.gone || 0), goneIs = l => { if (C && Array.isArray(l)) seats().forEach((s, i) => { if (s) s.gone = onlyPerks(l[i]); }); };   // what is used up, such as a second life

export function coopStop(){ C = null; hidePerks(); freshOwn(); }
export const coopPower = (f, t, head, how) => t.sort && C ? (how ? 1 : soak(t, f, head, '', C.on ? C.tw : '')) * boost(f, t, head, C.comboT > 0 ? C.combo : 0) : 1, coopAim = (o, d) => C ? bend(player, o, d, C.list) : d;   // on the computer of whoever shoots
export function coopBefore(dt){ if (C){ if (C.on && C.tw === 'moon') A.moon = T + .2; own1(W, player, dt); } }   // around playerUpdate()
export function coopAfter(dt){ if (C){ own2(W, player, dt); butter(player, dt, C.on && C.tw === 'butter'); } }

/* ---------- players ---------- */
export const coopArms = (t, g) => ({...fit(t, arms(duel.w, t, g)), mx:2});   // mx: how much more than usual the host believes. A boss that sees stars takes double
export function regrow(f, i){   // everything somebody picked so far, on the body they have now
  const l = i === room().me ? C.taken : seats()[i] && seats()[i].perks; const s = seats()[i], gone = s && s.gone || {}; for (const p of PERKS) if (p.id !== 'heal') for (let n = ((l && l[p.id]) || 0) - (gone[p.id] || 0); n > 0; n--) grow(f, p);
}
export const coopMayRise = s => !C.on || (C.wave <= 1 && !s.d);   // after a wave, or at the very start
function bitten(p, dmg, f){   // host: enemy f hurt the player p. Returns the health that is left
  const s = seats()[p.seat]; if (!C || !s || s.dead || duel.over) return 0; if (p.safeT > 0 || p.god || safe(p) || (powers(s) || 0).god) return p.hp; dmg = onWound(W, p, dmg, f); if (!(dmg > 0)) return p.hp; p.hp -= shield(p) ? dmg * .4 : dmg; C.clean = false;
  if (p.seat === room().me) ouch(f, dmg); else if (s.c) s.c.send({t:'ow', e:f.id, d:dmg});
  if (p.hp <= 0 && !saved(W, p)){ const m = {t:'down', i:p.seat, d:s.d + 1, b:f.id}; all(m); wentDown(m); if (!living().length) finish(); return 0; } return p.hp;
}
function wentDown(m){
  const s = seats()[m.i]; if (!s || !s.f || s.dead) return; s.d = num(m.d, 0, 9999); down(m.i); feed(s.name + ' is down'); const l = living();
  if (m.i === room().me) say('You are down', ((m.b != null && foeOf(m.b) ? nameOf(foeOf(m.b)) + ' got you. ' : '') + howYouDied(m.b != null ? foeOf(m.b) : null, 0) + (l.length ? ' You come back when the wave is over.' : '')).trim(), 2.4, 'bad'); else if (l.length === 1 && l[0] === ME()) say('It is all on you', 'Finish the wave and the others come back.', 2.4); rows();
}

/* ---------- enemies ---------- */
const card = f => ({t:'en', id:f.id, s:f.sort, w:f.wave, q:f.tw, x:r1(f.pos.x), z:r1(f.pos.z), n:f.more, h:Math.round(f.hp), a:r1(T - f.born)});
function appear(sort, at){ const [x, z] = at || spotNear(W.up()), f = put(sort, C.wave, x, z, ++C.ids, sort === 'boss' ? 1 + TOUGH * (inside().length - 1) : 1); all(card(f)); return f; }
function put(sort, w, x, z, id, more, tw = C.tw){ const f = makeFoe(sort, w, x, z, {more, boss:C.plan.boss(w), tw}); f.id = id; f.more = more; f.tw = tw; C.list.push(f); return f; }
function away(f){ A.sc.remove(f.mesh, f.bub); const i = C.list.indexOf(f); if (i >= 0) C.list.splice(i, 1); if (f.sort === 'boss') setBoss(null); }
export function coopStrike(f, tgt, dmg, head, w = 0){   // from a gun on this computer. f: a player, or one of them
  const R = room(); if (f.sort){ if (R.host) bitten(tgt, dmg, f); return tgt.hp; } if (R.host) return hit(tgt, dmg, f.seat, head, w); R.c.send({t:'hit', e:tgt.id, d:dmg, h:head ? 1 : 0, w}); return tgt.hp - (tgt.shieldT > 0 ? dmg * .4 : dmg);
}
function hit(f, dmg, by, head, w){   // host. w: 0 a gun, 1 cannon, 2 thrown, 3 a shove, 4 landing on it and such, 5 an upgrade
  if (!f || f.dead || duel.over) return 0; const s = seats()[by], p = s && s.f || null; if (w === 3 && p){ if (p.pos.distanceTo(f.pos) > 6) return f.hp; shoved(f, p); } if (w === 4 && p && p.pos.distanceTo(f.pos) > 9) return f.hp;
  if (f.ward) return f.hp; if (w) dmg *= soak(f, p, head, 'x', C.tw); if (!(dmg > 0)) return f.hp; f.hp -= f.shieldT > 0 ? dmg * .4 : dmg; if (f.hp <= 0) fell(f, by, head, w); if (p && !duel.over && C) onHit(W, p, f, dmg, w > 3 ? 'perk' : ''); return f.hp;
}
export function coopHit(i, m){ const f = C && C.list.find(q => q.id === m.e); if (f) hit(f, num(m.d, 0, 9999), i, !!m.h, num(m.w, 0, 4) | 0); }   // host: seat i says so
function fell(f, by, head, w){   // host
  f.dead = true; const s = seats()[by], real = !f.S.extra, e = A.half - 1; C.combo = C.comboT > 0 ? Math.min(8, C.combo + 1) : 0; C.comboT = 3; if (real){ C.kills++; C.score += Math.round((f.S.pts + (head ? 50 : 0)) * (1 + C.combo * .25)); }
  const m = {t:'ex', id:f.id, by, h:head ? 1 : 0, w:w > 1 ? w : 0, x:w === 2 && s && s.dead ? 1 : 0, k:s ? s.k + (real ? 1 : 0) : 0}, at = f.pos; all(m); fallen(m);
  if (f.sort === 'twin') for (const q of [-.7, .7]) appear('rush', [clamp(at.x + q, -e, e), at.z]); if (C.tw === 'fuse') burst(W, f); if (s && s.f && !s.dead){ if (s.bot) ownKill(s.f); onKill(W, s.f, f, -f.hp); }
}
function fallen(m){   // everybody sees it
  const f = C.list.find(q => q.id === m.id); if (!f) return; f.dead = true; away(f); if (m.q){ sfx.alarm(); say('A pawn promoted', 'Somebody should have shot it.'); return announcer.speak('Promotion', {rare:25}); }
  const s = seats()[m.by], by = s && !s.dead ? s.f : null; breakUp(f, false, by); if (by && !m.w) counted(by); if (s) s.k = num(m.k, 0, 99999); if (m.by === room().me){ tallyKill(m.h, m.x); jobKill('coop', m.w === 2 ? 'toss' : m.w, m.h); if (m.w === 2) announcer.speak(TOSS[player.t].die, {rare:45}); if (!ME().dead) ownKill(player); } if (f.sort === 'boss'){ C.bossGone = C.wave; say(NAMES[f.t] + ' down', 'It was only ever a pawn.'); sfx.down(); } rows();
}
function prey(f, dt){   // whoever is nearest, and it doesn't change its mind all the time
  const h = hunted(f); if (h) return h; if ((f.preyT = (f.preyT || 0) - dt) > 0 && f.prey && living().some(s => s.f === f.prey)) return f.prey; f.preyT = .8 + Math.random() * .5; let b = null, bs = 1e9; for (const s of living()){ const d = s.f.pos.distanceTo(f.pos) * (sees(f, s.f) ? 1 : 1.5); if (d < bs){ bs = d; b = s.f; } } return f.prey = b;
}
export function coopTarget(f){ let b = null, bs = 1e9; for (const e of enemies()){ if (e.dead) continue; if (e.see < .3 || e.ward) continue; const d = e.pos.distanceTo(f.pos) * (sees(f, e) ? 1 : 2.2); if (d < bs){ bs = d; b = e; } } return b || C.list[0] || null; }   // for a bot on your side

/* ---------- waves ---------- */
export function coopStep(dt){
  const R = room(); C.comboT -= dt; C.secs += dt; W.wave = C.wave; W.twist = C.on ? C.tw : '';
  if (!C.on){ C.brk -= dt; const s = Math.ceil(C.brk); if (C.offer && $('perksT')) $('perksT').textContent = Math.max(0, s) + ' s. ' + C.next; if (!C.offer && C.wave && s !== C.shown && s > 0 && s <= 3){ C.shown = s; say('Wave ' + (C.wave + 1) + ' in ' + s, '', 1.2); } if (C.offer && C.brk <= 0) coopTake(0); }
  if (R.host){ stepSoon(W); if (!C || duel.over) return; step(W, W.up(), dt); if (!C || duel.over) return; } pets(W.up(), dt); if (!C || duel.over) return; const late = slower(inside().map(s => s.f));
  if (A.big) xray(C.list, C.on && C.left <= 3);   // the last few are hard to find out there
  if (!R.host){ for (const f of C.list){ const p = f.net.pos, go = Math.min(1, Math.hypot(p.x - f.pos.x, p.z - f.pos.z) * 5); remoteUpdate(f, dt); if (f.bite || f.S.lob) hop(f, dt, go); look(f, dt); if (f.net.hot && Math.random() < dt * 5) spark(V3(f.pos.x, f.pos.y + f.h * .6, f.pos.z), 0xff8a2a); if (f.t === 'p' && !f.S.extra && T - f.born - late > PROMOTE - WARN) warn(f); } return; }
  if (!C.on){ if (C.brk <= 0) start(); return; }
  C.spawnT -= dt; if (C.queue.length && C.list.length < crowdOf(inside().length) && C.spawnT <= 0){ C.spawnT = Math.max(.35, 1.5 - C.wave * .08) / Math.sqrt(inside().length || 1); appear(C.queue.shift()); }
  for (const f of [...C.list]){
    if (f.dead) continue; const p = W.lures.length && lured(W, f) || prey(f, dt); if (p) act(W, f, p, dt); if (duel.over || !C) return; if (f.dead) continue; look(f, dt);
    if (f.t === 'p' && !f.S.extra){ const age = T - f.born - late; if (age > PROMOTE - WARN) warn(f); if (age > PROMOTE && C.list.filter(x => x.sort === 'queen').length < 2){ const at = [f.pos.x, f.pos.z], m = {t:'ex', id:f.id, by:-1, q:1}; all(m); fallen(m); appear('queen', at); } }
  }
  C.left = C.list.length + C.queue.length; if (!C.left) cleared();
}
function start(){ const w = C.wave + 1; C.queue = waveOf(w, 1 + MORE * (inside().length - 1), Math.random, C.plan.twist(w)); C.spawnT = .4; C.clean = true; C.left = C.queue.length; const m = {t:'cw', on:1, w}; all(m); wave(m); }
const HANDY = ['dmg', 'mag', 'rl', 'rate', 'hp', 'heal', 'hs', 'vamp', 'pierce', 'fork', 'boom', 'burn', 'ice', 'zap', 'spill', 'hole', 'turn', 'mine', 'split', 'swin', 'prep', 'exec', 'last', 'slay', 'life', 'regen', 'dodge', 'thorn', 'stale', 'decoy', 'orbit', 'drone', 'glass'];   // what a bot can do something with
function cleared(){
  C.on = false; const plus = 200 * C.wave + (C.clean ? 500 : 0) + (C.tw ? TWIST_PTS : 0); C.score += plus; for (const s of living()) s.f.hp = Math.min(s.f.max, s.f.hp + s.f.max * .35);
  seats().forEach((s, i) => { if (s && s.in && s.dead) rise(i); }); const m = {t:'cw', on:0, w:C.wave, p:plus, c:C.clean ? 1 : 0, b:PAUSE}; all(m); wave(m);
  seats().forEach((s, i) => { if (s && s.bot && s.f){ const l = drawPerks(s.perks, s.f, C.wave, Math.random, PERKS.filter(p => !HANDY.includes(p.id))); if (l.length) coopPerk(i, l[0].id); } });
}
function wave(m){   // everybody
  C.wave = num(m.w, 0, 999); C.on = !!m.on; C.shown = -1; const w = C.wave;
  C.fresh = C.on; if (m.on){ if (C.offer) coopTake(0); C.brk = 0; C.tw = C.plan.twist(w); if (C.tw) twistOn(C.tw); sfx.wave(); rows(); const b = C.plan.boss(w), n = NEW[w]; return C.tw ? say(TWISTS[C.tw].name, TWISTS[C.tw].text, 3) : b ? say('Wave ' + w + ': the ' + NAMES[b].toLowerCase(), LEARN[b], 4) : n ? say(n[1], n[2], 3.2) : say('Wave ' + w, ''); }
  if (C.tw) twistOn(''); C.tw = ''; C.brk = num(m.b, 0, 60); C.left = 0; C.next = ahead(C.plan, w + 1); sfx.perk(); say('Wave ' + w + ' cleared', '+' + num(m.p, 0, 1e6) + (m.c ? ', and not a scratch on anybody' : ''), 2.5); C.rolls = 0; C.free = rerolls(player); if (room().me >= 0 && !ME().dead) offer(); rows();
}
function offer(not = []){ C.offer = drawPerks(C.taken, player, C.wave, Math.random, not); if (C.offer.length) showPerks(C.offer, C.free, ' '); else C.offer = null; }
export function coopTake(n){   // true: there was something to take
  if (!C || !C.offer) return false; if (n === C.offer.length && C.free > 0){ C.free--; sfx.swap(); offer(C.offer); return true; } const p = C.offer[n]; if (!p) return true; C.offer = null; hidePerks(); if (ME().dead) return true; C.last = {w:C.wave, id:p.id}; sfx.perk(); const R = room();
  if (!p.dice){ C.taken[p.id] = (C.taken[p.id] || 0) + 1; grow(player, p); say(p.name, p.text, 1.6); } if (R.host) coopPerk(R.me, p.id); else R.c.send({t:'perk', id:p.id}); return true;
}
export function coopPerk(i, id){   // host: seat i took this one. One for every wave
  const s = seats()[i], p = perk(id), mine = i === room().me; if (!C || !s || !p || !s.f || s.took >= C.wave || (s.perks[id] || 0) >= p.max) return; s.took = C.wave; const l = p.dice ? rollDice(s.perks, s.f) : [p], m = {t:'cg', i, d:p.dice ? 1 : 0, l:l.map(q => q.id)}; got(m, mine && !p.dice); all(m);
  if (!C.on && C.brk > 3 && inside().every(q => q.bot || q.took >= C.wave)){ C.brk = 3; all({t:'cb', b:3}); }
}
function got(m, had){   // somebody has these now. had: your own computer knew already
  const s = seats()[m.i], me = m.i === room().me; if (!s || !C) return; s.perks = s.perks || {}; if (m.d != null) s.took = C.wave; const l = (Array.isArray(m.l) ? m.l : []).slice(0, 200).map(perk).filter(Boolean);
  for (const p of l){ s.perks[p.id] = Math.min(p.max, (s.perks[p.id] || 0) + 1); if (me && !had) C.taken[p.id] = (C.taken[p.id] || 0) + 1; if (!had && s.f && !s.dead) grow(s.f, p); } if (me && m.d && l.length) say(l.map(q => q.name).join(' and '), 'The dice have spoken.', 2.4);
}

/* ---------- what the host tells ---------- */
export const coopState = () => ({e:C.list.map(f => [f.id, ...[f.pos.x, f.pos.y, f.pos.z, f.yaw].map(v => Math.round(v * 100)), Math.ceil(f.hp), (f.shieldT > 0 ? 1 : 0) + (f.rl > 0 ? 2 : 0) + (aiming(f) ? 4 : 0) + flagsOf(f) + (f.stone > T ? 32 : 0) + (f.ward ? 64 : 0) + (f.weak > T ? 128 : 0) + (f.burnT > 0 ? 256 : 0)]), o:[C.score, C.left, C.kills, C.comboT > 0 ? C.combo : 0]});
export function coopSync(m){   // guest: 20 times a second
  if (!C) return; if (Array.isArray(m.o)){ C.fresh = false; C.score = num(m.o[0], 0, 1e9); C.left = num(m.o[1], 0, 999); C.kills = num(m.o[2], 0, 1e6); C.combo = num(m.o[3], 0, 8); C.comboT = 1; } if (!Array.isArray(m.e)) return;
  for (const e of m.e.slice(0, 60)) if (Array.isArray(e)){ const f = C.list.find(q => q.id === e[0]); if (!f) continue; const h = A.half - .4; f.net.pos.set(num(e[1] / 100, -h, h), num(e[2] / 100, 0, 12), num(e[3] / 100, -h, h)); f.net.yaw = num(e[4] / 100, -1e4, 1e4); f.hp = num(e[5], -99, 99999); f.net.sh = e[6] & 1; f.net.rl = e[6] & 2; f.net.sc = e[6] & 4; takeFlags(f.net, e[6]); f.shieldT = f.net.sh ? 1 : 0; if (e[6] & 32) f.stone = T + .1; f.ward = !!(e[6] & 64); if (e[6] & 128) f.weak = T + .1; f.net.hot = e[6] & 256; }
}
const SEEN = {ring:['x', 'z', 'r', 's'], lane:['x', 'z', 'u', 'v', 'w', 's'], lob:['a', 'b', 'x', 'z', 'r', 's'], boom:['x', 'z', 'r'], beam:['x', 'z', 'u', 'v'], zap:[], bang:['x', 'z', 'r'], pop:['x', 'z', 'r'], hole:['x', 'z', 's'], mine:['x', 'z'], copy:['x', 'z', 's', 'y'], pal:['x', 'z', 's', 'w'], life:['x', 'z'], stale:[], push:['x', 'z', 's']};
function seen(m){   // guest: something to look at. Only numbers get through, and only small ones
  if (!m || !Object.hasOwn(SEEN, m.k)) return; const h = A.half, o = {k:m.k}, most = {r:8, s:20, w:300, y:99}; for (const k of SEEN[m.k]) o[k] = num(m[k], k in most ? 0 : -h, most[k] || h); for (const k of ['c', 'n', 'i']) if (Number.isInteger(m[k]) && m[k] >= 0 && m[k] <= 0xffffff) o[k] = m[k];
  if (m.k === 'zap'){ for (const k of ['a', 'b']) o[k] = [0, 1, 2].map(j => num(m[k] && m[k][j], -h, h)); o.c = o.c ?? 0x8fd0ff; } if (m.k === 'copy') o.y = num(m.y, -99, 99);
  if (m.k === 'push'){ if (o.i === room().me && !ME().dead) pushed(player, o.x, o.z, Math.min(o.s, 14)); return; } if (!showPerk(o)) show(o);
}
export function coopHeard(m){   // guest
  if (!C || duel.over) return;
  switch (m.t){
    case 'en': { const w = num(m.w, 1, 999), h = A.half - .5; if ((m.s !== 'boss' && !Object.hasOwn(SORTS, m.s)) || (m.s === 'boss' && w % 5) || C.list.length > 60 || !Number.isInteger(m.id)) return; const f = put(m.s, w, num(m.x, -h, h), num(m.z, -h, h), m.id, num(m.n, 1, 9), Object.hasOwn(TWISTS, m.q) ? m.q : ''); f.hp = num(m.h, 1, 99999); f.born = T - num(m.a, 0, 99); f.net = {pos:f.pos.clone(), yaw:0, sh:0}; break; }
    case 'ex': fallen(m); break;
    case 'cw': wave(m); break;
    case 'cb': C.brk = Math.min(C.brk, num(m.b, 0, 60)); break;
    case 'cf': seen(m.m); break;
    case 'cs': say(String(m.a).slice(0, 60), String(m.b || '').slice(0, 90), 2.2); break;
    case 'cg': if (m.i >= 0 && m.i < 8) got(m, m.i === room().me && m.d === 0); break;   // without d it is the whole list again, for somebody who comes in or comes back
    case 'down': if (m.i >= 0 && m.i < 8) wentDown(m); break;
  }
}
export function coopCatchUp(send, more){ send({t:'cn', w:C.wave, on:C.on ? 1 : 0, b:Math.max(0, C.brk), r:more ? 1 : 0}); if (!more) seats().forEach((s, i) => { if (s && s.perks) send({t:'cg', i, l:PERKS.flatMap(p => Array(Math.max(0, (s.perks[p.id] || 0) - ((s.gone || {})[p.id] || 0))).fill(p.id))}); }); for (const f of C.list) send(card(f)); }   // for somebody who comes in later, or (more) was here all along and only lost the host
export function coopNow(m){ if (!C) return; if (m.r) return coopFrom(m); C.wave = num(m.w, 0, 999); C.on = !!m.on; C.brk = num(m.b, 0, 60); C.tw = C.on ? C.plan.twist(C.wave) : ''; if (C.tw) twistOn(C.tw); }
export const foeOf = id => enemies().find(f => f.id === id);

/* ---------- the end ---------- */
export function coopEnd(list){   // the words for it, and your best one in this browser. list: the players
  const n = list.length, o = lsRead(KEY, {}) || {}, best = o.now && o.now.s > 0 ? o.now : null, me = ME(), top = !duel.odd && me.name && C.score > (best ? best.s : 0); if (top) lsWrite(KEY, {...o, now:{s:C.score, w:C.wave, n, at:Date.now()}});   // o.best: from before the new pawns and upgrades
  if (C.tw) twistOn(''); const c = {taken:C.taken, tiles:[[C.kills, 'down, together'], [clock(C.secs), 'survived'], ...(list.includes(me) ? [[me.k, 'down by you'], [duel.fired ? Math.round(100 * (duel.landed || 0) / duel.fired) + '%' : '\u2013', 'of your shots hit']] : [])]};
  return {title:top && best ? 'New team record' : 'Overrun', text:C.score.toLocaleString() + ' points, wave ' + C.wave + '.\n' + list.map(s => s.name + (s === ME() ? ' (you)' : '') + ', ' + s.k + ' down, went down ' + (s.d === 1 ? 'once' : s.d + ' times')).join('\n') + (best && ME().name ? '\n' + (top ? 'The old record was ' : 'Your record with friends is ') + Number(best.s).toLocaleString() + ', wave ' + best.w + '.' : '') + (C.wave <= 2 ? '\nThey were pawns. There were several of you.' : ''), card:() => endCard(c)};
}
