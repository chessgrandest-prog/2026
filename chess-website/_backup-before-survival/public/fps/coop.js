import { aiming } from './scope.js';
import { arms } from './rules.js'; import { TOSS } from './arms.js';
import { grow } from './swap.js'; import { howYouDied } from './hud.js';
import { $, V3, clamp, NAMES, ARMS, A, T, player, duel, sfx, phys, botThink, remoteUpdate, ouch, spark, tracer, breakUp, setBoss, sees, announcer, lsRead, lsWrite } from './game.js';
import { counted } from './rigs.js';
import { knock as shoved, flagsOf, takeFlags } from './moves.js'; import { powers, hunted } from './mods.js';
import { PERKS, PROMOTE, WARN, BREAK, waveOf, makeFoe, walk, hop, warn, fit, threePerks, showPerks } from './survival.js';
import { room, ME, all, feed, say, rows, num, finish, rise, down, shield, tallyKill } from './ffa.js';
/* FPS Chess, Survival with friends: the waves of survival.js against up to four players. The rooms, the lobby and the players come from ffa.js.

   The host's computer moves the pawns, and keeps their health, everybody's health and the score. Players say what they hit.
   host to guests:  en: an enemy appears   ex: one is gone   cw: a wave starts or is over   cb: the break gets shorter   down: a player is down
                    and with the positions in ffa.js: e, where the enemies are, and o, the score and how many are left
   guests to host:  hit with e: I hit this enemy   perk: the upgrade I took
   Whoever goes down watches until the wave is over. Everybody picks their own upgrades. The host remembers them too, because health lives there.
   These scores stay in this browser (chessfile.fpscoop): the leaderboard is for people who are alone with their pawns. */
const KEY = 'chessfile.fpscoop', MORE = .65, TOUGH = .6;   // MORE: how many more pawns for every extra player. TOUGH: how much more health for the big one
let C = null;
const seats = () => room().seats, inside = () => seats().filter(s => s && s.in), living = () => seats().filter(s => s && !s.dead && s.f), crowd = () => 8 + 2 * Math.max(0, inside().length - 1), r1 = v => Math.round(v * 100) / 100;
export const enemies = () => C ? C.list : [];
export const coopWave = () => C ? C.wave : 0, coopScore = () => C ? C.score : 0, coopOn = () => !!C && C.on;
export const coopTitle = () => !C || !C.wave ? 'Get ready' : 'Wave ' + C.wave + (C.on && C.left ? ', ' + C.left + ' left' : '');
export function coopStart(){ C = {list:[], wave:0, on:false, queue:[], brk:4, score:0, kills:0, combo:0, comboT:0, spawnT:0, taken:{}, offer:null, ids:0, clean:true, shown:-1, left:0, seen:0}; for (const s of seats()) if (s){ s.perks = {}; s.took = 0; } }
export function coopStop(){ C = null; $('perks').hidden = true; }

/* ---------- players ---------- */
export const coopArms = (t, g) => fit(t, arms(duel.w, t, g));
export function regrow(f, i){   // everything somebody picked so far, on the body they have now
  const l = i === room().me ? C.taken : seats()[i] && seats()[i].perks; for (const p of PERKS) if (p.id !== 'heal') for (let n = (l && l[p.id]) || 0; n > 0; n--) grow(f, p);
}
export const coopMayRise = s => !C.on || (C.wave <= 1 && !s.d);   // after a wave, or at the very start
function bitten(p, dmg, f){   // host: enemy f hurt the player p. Returns the health that is left
  const s = seats()[p.seat]; if (!C || !s || s.dead || duel.over) return 0; if (p.safeT > 0 || p.god || (powers(s) || 0).god) return p.hp; p.hp -= shield(p) ? dmg * .4 : dmg; C.clean = false;
  if (p.seat === room().me) ouch(f, dmg); else if (s.c) s.c.send({t:'ow', e:f.id, d:dmg});
  if (p.hp <= 0){ const m = {t:'down', i:p.seat, d:s.d + 1, b:f.id}; all(m); wentDown(m); if (!living().length) finish(); return 0; } return p.hp;
}
function wentDown(m){
  const s = seats()[m.i]; if (!s || !s.f || s.dead) return; s.d = num(m.d, 0, 9999); down(m.i); feed(s.name + ' is down'); const l = living();
  if (m.i === room().me) say('You are down', (howYouDied(m.b != null ? foeOf(m.b) : null, 0) + (l.length ? ' You come back when the wave is over.' : '')).trim(), 2.4, 'bad'); else if (l.length === 1 && l[0] === ME()) say('It is all on you', 'Finish the wave and the others come back.', 2.4); rows();
}

/* ---------- enemies ---------- */
function place(){   // at the side, away from everybody
  let b = null, bs = -1; const l = living(); for (let i = 0; i < 16; i++){ const a = Math.random() * 22 - 11, s = Math.random() < .5 ? -11 : 11, [x, z] = Math.random() < .5 ? [a, s] : [s, a]; if (!A.nav.free(x, z)) continue; let d = 14; for (const p of l) d = Math.min(d, Math.hypot(x - p.f.pos.x, z - p.f.pos.z) + (A.nav.clear(x, z, p.f.pos.x, p.f.pos.z) ? 0 : 3)); d += Math.random() * 3; if (d > bs){ bs = d; b = [x, z]; } } return b || [-11, -11];
}
const card = f => ({t:'en', id:f.id, s:f.sort, w:f.wave, x:r1(f.pos.x), z:r1(f.pos.z), n:f.more, h:Math.round(f.hp), a:r1(T - f.born)});
function appear(sort, at){ const [x, z] = at || place(), f = put(sort, C.wave, x, z, ++C.ids, sort === 'boss' ? 1 + TOUGH * (inside().length - 1) : 1); all(card(f)); return f; }
function put(sort, w, x, z, id, more){ const f = makeFoe(sort, w, x, z, more); f.id = id; f.wave = w; f.more = more; C.list.push(f); return f; }
function away(f){ A.sc.remove(f.mesh, f.bub); const i = C.list.indexOf(f); if (i >= 0) C.list.splice(i, 1); if (f.sort === 'boss') setBoss(null); }
export function coopStrike(f, tgt, dmg, head, w = 0){   // from a gun on this computer. f: a player, or one of them
  const R = room(); if (f.sort) return R.host ? bitten(tgt, dmg, f) : tgt.hp; if (R.host) return hit(tgt, dmg, f.seat, head, w); R.c.send({t:'hit', e:tgt.id, d:dmg, h:head ? 1 : 0, w}); return tgt.hp - (tgt.shieldT > 0 ? dmg * .4 : dmg);
}
function hit(f, dmg, by, head, w){ if (!f || f.dead || duel.over) return 0; const s = seats()[by]; if (w === 3 && s && s.f){ if (s.f.pos.distanceTo(f.pos) > 6) return f.hp; shoved(f, s.f); } f.hp -= f.shieldT > 0 ? dmg * .4 : dmg; if (f.hp <= 0) fell(f, by, head, w); return f.hp; }
export function coopHit(i, m){ const f = C && C.list.find(q => q.id === m.e); if (f) hit(f, num(m.d, 0, 9999), i, !!m.h, m.w | 0); }   // host: seat i says so
function fell(f, by, head, w){   // host
  f.dead = true; const s = seats()[by]; C.kills++; C.combo = C.comboT > 0 ? Math.min(8, C.combo + 1) : 0; C.comboT = 3; C.score += Math.round((f.S.pts + (head ? 50 : 0)) * (1 + C.combo * .25));
  if (s && s.f && !s.dead && s.f.vamp) s.f.hp = Math.min(s.f.max, s.f.hp + s.f.vamp); const m = {t:'ex', id:f.id, by, h:head ? 1 : 0, w:w === 2 || w === 3 ? w : 0, x:w === 2 && s && s.dead ? 1 : 0, k:s ? s.k + 1 : 0}, at = f.pos; all(m); fallen(m);
  if (f.sort === 'twin') for (const q of [-.7, .7]) appear('rush', [clamp(at.x + q, -11, 11), at.z]);
  if (s && s.f && s.f.fork){ let n = null, nd = 6; for (const e of C.list){ const d = e.pos.distanceTo(at); if (d < nd && !e.dead){ nd = d; n = e; } } if (n){ tracer(V3(at.x, 1, at.z), V3(n.pos.x, 1, n.pos.z), 0x8fd0ff); spark(V3(n.pos.x, 1, n.pos.z), 0x8fd0ff); hit(n, s.f.fork, by, false); } }
}
function fallen(m){   // everybody sees it
  const f = C.list.find(q => q.id === m.id); if (!f) return; f.dead = true; away(f); if (m.q){ sfx.alarm(); say('A pawn promoted', 'Somebody should have shot it.'); return announcer.speak('Promotion', {rare:25}); }
  const s = seats()[m.by], by = s && !s.dead ? s.f : null; breakUp(f, false, by); if (by && !m.w) counted(by); if (s) s.k = num(m.k, 0, 99999); if (m.by === room().me){ tallyKill(m.h, m.x); if (m.w === 2) announcer.speak(TOSS[player.t].die, {rare:45}); } if (f.sort === 'boss'){ say(NAMES[f.t] + ' down', 'It was only ever a pawn.'); sfx.down(); } rows();
}
function prey(f, dt){   // whoever is nearest, and it doesn't change its mind all the time
  const h = hunted(f); if (h) return h; if ((f.preyT = (f.preyT || 0) - dt) > 0 && f.prey && living().some(s => s.f === f.prey)) return f.prey; f.preyT = .8 + Math.random() * .5; let b = null, bs = 1e9; for (const s of living()){ const d = s.f.pos.distanceTo(f.pos) * (sees(f, s.f) ? 1 : 1.5); if (d < bs){ bs = d; b = s.f; } } return f.prey = b;
}
export function coopTarget(f){ let b = null, bs = 1e9; for (const e of enemies()){ if (e.dead) continue; const d = e.pos.distanceTo(f.pos) * (sees(f, e) ? 1 : 2.2); if (d < bs){ bs = d; b = e; } } return b; }   // for a bot on your side

/* ---------- waves ---------- */
export function coopStep(dt){
  const R = room(); C.comboT -= dt;
  if (!C.on){ C.brk -= dt; const s = Math.ceil(C.brk); if (!C.offer && C.wave && s !== C.shown && s > 0 && s <= 3){ C.shown = s; say('Wave ' + (C.wave + 1) + ' in ' + s, '', 1.2); } if (C.offer && C.brk <= 0) coopTake(0); }
  if (!R.host){ for (const f of C.list){ const p = f.net.pos, go = Math.min(1, Math.hypot(p.x - f.pos.x, p.z - f.pos.z) * 5); remoteUpdate(f, dt); if (f.bite) hop(f, dt, go); if (f.t === 'p' && T - f.born > PROMOTE - WARN) warn(f); } return; }
  if (!C.on){ if (C.brk <= 0) start(); return; }
  C.spawnT -= dt; if (C.queue.length && C.list.length < crowd() && C.spawnT <= 0){ C.spawnT = Math.max(.35, 1.5 - C.wave * .08) / Math.sqrt(inside().length || 1); appear(C.queue.shift()); }
  for (const f of [...C.list]){
    if (f.dead) continue; const p = prey(f, dt); if (p){ if (f.bite) walk(f, p, C.list, dt, (q, e) => bitten(q, e.bite, e)); else botThink(f, p, dt); } if (duel.over || !C) return;
    if (f.t === 'p' && !f.dead){ const age = T - f.born; if (age > PROMOTE - WARN) warn(f); if (age > PROMOTE && C.list.filter(x => x.sort === 'queen').length < 2){ const at = [f.pos.x, f.pos.z], m = {t:'ex', id:f.id, by:-1, q:1}; all(m); fallen(m); appear('queen', at); } }
  }
  C.left = C.list.length + C.queue.length; if (!C.left) cleared();
}
function start(){ const w = C.wave + 1; C.queue = waveOf(w, 1 + MORE * (inside().length - 1)); C.spawnT = .4; C.clean = true; C.left = C.queue.length; const m = {t:'cw', on:1, w}; all(m); wave(m); }
function cleared(){
  C.on = false; const plus = 200 * C.wave + (C.clean ? 500 : 0); C.score += plus; for (const s of living()) s.f.hp = Math.min(s.f.max, s.f.hp + s.f.max * .35);
  seats().forEach((s, i) => { if (s && s.in && s.dead) rise(i); }); const m = {t:'cw', on:0, w:C.wave, p:plus, c:C.clean ? 1 : 0, b:BREAK}; all(m); wave(m);
  seats().forEach((s, i) => { if (s && s.bot && s.f){ const l = threePerks(s.perks, s.f); if (l.length) coopPerk(i, l[0].id); } });
}
function wave(m){   // everybody
  C.wave = num(m.w, 0, 999); C.on = !!m.on; C.shown = -1; if (m.on){ if (C.offer) coopTake(0); C.brk = 0; sfx.wave(); rows(); return say('Wave ' + C.wave, C.wave % 5 === 0 ? 'One of them made it to the last rank.' : ''); }
  C.brk = num(m.b, 0, 60); C.left = 0; sfx.perk(); say('Wave ' + C.wave + ' cleared', '+' + num(m.p, 0, 1e6) + (m.c ? ', and not a scratch on anybody' : ''), 2.5); if (!ME().dead){ C.offer = threePerks(C.taken, player); showPerks(C.offer); } rows();
}
export function coopTake(n){   // true: there was something to take
  if (!C || !C.offer) return false; const p = C.offer[n]; if (!p) return true; C.offer = null; $('perks').hidden = true; if (ME().dead) return true; C.taken[p.id] = (C.taken[p.id] || 0) + 1; grow(player, p); sfx.perk(); say(p.name, p.text, 1.6); const R = room(); if (R.host) coopPerk(R.me, p.id); else R.c.send({t:'perk', id:p.id}); return true;
}
export function coopPerk(i, id){   // host: seat i took this one. One for every wave
  const s = seats()[i], p = PERKS.find(q => q.id === id); if (!C || !s || !p || s.took >= C.wave || (s.perks[id] || 0) >= p.max) return; s.took = C.wave; s.perks[id] = (s.perks[id] || 0) + 1; if (i !== room().me && s.f) grow(s.f, p);
  if (!C.on && C.brk > 3 && inside().every(q => q.bot || q.took >= C.wave)){ C.brk = 3; all({t:'cb', b:3}); }
}

/* ---------- what the host tells ---------- */
export const coopState = () => ({e:C.list.map(f => [f.id, ...[f.pos.x, f.pos.y, f.pos.z, f.yaw].map(v => Math.round(v * 100)), Math.ceil(f.hp), (f.shieldT > 0 ? 1 : 0) + (f.rl > 0 ? 2 : 0) + (aiming(f) ? 4 : 0) + flagsOf(f)]), o:[C.score, C.left, C.kills]});
export function coopSync(m){   // guest: 20 times a second
  if (!C) return; if (Array.isArray(m.o)){ C.score = num(m.o[0], 0, 1e9); C.left = num(m.o[1], 0, 999); C.kills = num(m.o[2], 0, 1e6); } if (!Array.isArray(m.e)) return;
  for (const e of m.e.slice(0, 60)) if (Array.isArray(e)){ const f = C.list.find(q => q.id === e[0]); if (!f) continue; const h = A.half - .4; f.net.pos.set(num(e[1] / 100, -h, h), num(e[2] / 100, 0, 12), num(e[3] / 100, -h, h)); f.net.yaw = num(e[4] / 100, -1e4, 1e4); f.hp = num(e[5], -99, 99999); f.net.sh = e[6] & 1; f.net.rl = e[6] & 2; f.net.sc = e[6] & 4; takeFlags(f.net, e[6]); f.shieldT = f.net.sh ? 1 : 0; }
}
const SORT = ['rush', 'gun', 'twin', 'queen', 'boss'];
export function coopHeard(m){   // guest
  if (!C || duel.over) return;
  switch (m.t){
    case 'en': { const w = num(m.w, 1, 999), h = A.half - .5; if (!SORT.includes(m.s) || (m.s === 'boss' && w % 5) || C.list.length > 60 || !Number.isInteger(m.id)) return; const f = put(m.s, w, num(m.x, -h, h), num(m.z, -h, h), m.id, num(m.n, 1, 9)); f.hp = num(m.h, 1, 99999); f.born = T - num(m.a, 0, 99); f.net = {pos:f.pos.clone(), yaw:0, sh:0}; break; }
    case 'ex': fallen(m); break;
    case 'cw': wave(m); break;
    case 'cb': C.brk = Math.min(C.brk, num(m.b, 0, 60)); break;
    case 'down': if (m.i >= 0 && m.i < 8) wentDown(m); break;
  }
}
export function coopCatchUp(send){ send({t:'cn', w:C.wave, on:C.on ? 1 : 0, b:Math.max(0, C.brk)}); for (const f of C.list) send(card(f)); }   // for somebody who comes in later
export function coopNow(m){ if (!C) return; C.wave = num(m.w, 0, 999); C.on = !!m.on; C.brk = num(m.b, 0, 60); }
export const foeOf = id => enemies().find(f => f.id === id);

/* ---------- the end ---------- */
export function coopEnd(list){   // the words for it, and your best one in this browser. list: the players
  const n = list.length, o = lsRead(KEY, {}), best = o && o.best && o.best.s > 0 ? o.best : null, top = !duel.odd && ME().name && C.score > (best ? best.s : 0); if (top) lsWrite(KEY, {...o, best:{s:C.score, w:C.wave, n, at:Date.now()}});
  return {title:top && best ? 'New team record' : 'Overrun', text:C.score.toLocaleString() + ' points, wave ' + C.wave + '.\n' + list.map(s => s.name + (s === ME() ? ' (you)' : '') + ', ' + s.k + ' down, went down ' + (s.d === 1 ? 'once' : s.d + ' times')).join('\n') + (best && ME().name ? '\n' + (top ? 'The old record was ' : 'Your record with friends is ') + Number(best.s).toLocaleString() + ', wave ' + best.w + '.' : '') + (C.wave <= 2 ? '\nThey were pawns. There were several of you.' : '')};
}
