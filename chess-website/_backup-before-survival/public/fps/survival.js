import { heatOf } from './fightmusic.js';
import * as THREE from 'three';
import { $, V3, clamp, NAMES, EXTRA, STATS, ARMS, myGun, gunRow, body, announcer, NO_MOUSE, A, T, player, duel, mode, paused, cfg, cam, sfx, DUEL_H, PH, HUMAN, MAT, mkFighter, phys, botThink, playerUpdate, hurt, spark, tracer, breakUp, enterMode, become, modeOver, leaveMode, setBoss, lockPointer, showOv, lsRead, lsWrite, pieceRow, markPick, setCfg, net, openModes, chunks, PGEO, GEO, pickTheme } from './game.js';
import { counted } from './rigs.js';
import { openFfa } from './ffa.js'; import { played } from './menu.js';
import { arms, deal, choiceOk, ruleName, fillRules } from './rules.js'; import { TOSS } from './arms.js';
import { grow, swapKey } from './swap.js'; import { howYouDied, lastFoe } from './hud.js';
import { note, openRecord, runStart, runEnd } from './record.js';
/* FPS Chess, Survival: you against endless waves of pawns. Your best runs are kept in this browser (chessfile.fpssurv), and on the leaderboard if you are signed in (record.js).
   coop.js is the same with friends, and uses the waves, enemies and upgrades of this file.
   accounts/fps.js checks scores with the numbers in waveOf(), SORTS, fell() and cleared(): change them there too.
   A pawn that stays alive for PROMOTE seconds becomes a queen, so hiding is a bad plan. Every fifth wave brings a bigger piece.
   To add an upgrade, add a line to PERKS. To change how hard it gets, look at waveOf() and SORTS. */
const KEY = 'chessfile.fpssurv', CROWD = 8; export const PROMOTE = 32, WARN = 7, BREAK = 14;   // CROWD: how many are on the floor at once, which is also what a slow laptop can draw
const FIT = {kshotgun:{dmg:4.8}, bsniperrifle:{pierce:1}, bhuntingrifle:{pierce:1}, pblunderbuss:{dmg:8}, nsawnoffshotgun:{dmg:8.4}, kroyalmagnum:{pierce:1}};   // slow guns get a little help against a crowd
export const fit = (t, st) => ({...st, ...FIT[t + st.gun.toLowerCase().replace(/[^a-z]/g, '')]});
const BOSS = ['n', 'r', 'b', 'q', 'k'];
// what comes at you. st: weapon numbers on top of the usual ones, lv: how well it shoots, pts: points
const SORTS = {
  rush:{t:'p', color:0xb8473c, st:{hp:28, sp:3.9}, bite:7, pts:100},
  gun:{t:'p', color:0, st:{hp:34, sp:3.2, dmg:4, rate:1.2, mag:8, rl:2.2}, lv:{spr:.06, see:.7, rate:1, strafe:.5}, pts:120},
  twin:{t:'p', color:0x6d5a8c, st:{hp:80, sp:2.9}, bite:12, pts:180, tall:true},
  queen:{t:'q', color:0xd9a836, st:{hp:110, sp:5, dmg:4, rate:.16}, lv:{spr:.05, see:.5, rate:1, strafe:.7}, pts:450}
};
const BOSSES = {n:{hp:240, dmg:5, sp:5.2}, r:{hp:420, dmg:3.5, sp:3.4}, b:{hp:260, dmg:26, rate:1.7, sp:4.6}, q:{hp:380, dmg:5, sp:5}, k:{hp:520, dmg:4, sp:4}};
const gun = p => !p || !p.st.none;
export const PERKS = [   // max: how often you can take it. go(st, p): st are the player's own weapon numbers, p is the player
  {id:'dmg', name:'Sharper arguments', text:'15% more damage', max:6, go:st => { st.dmg *= 1.15; }},
  {id:'mag', name:'Deeper pockets', text:'40% more shots before a reload', max:4, when:gun, go:(st, p) => { st.mag = Math.ceil(st.mag * 1.4); p.ammo = st.mag; p.rl = 0; }},
  {id:'rl', name:'Fast hands', text:'Reload 25% faster, or get the next throw sooner', max:4, go:st => { st.rl *= .75; }},
  {id:'rate', name:'Time trouble', text:'Shoot 12% faster', max:4, go:st => { st.rate *= .88; }},
  {id:'hp', name:'Weighted base', text:'25 more health, for good', max:6, go:(st, p) => { p.max += 25; p.hp += 25; }},
  {id:'heal', name:'Fresh varnish', text:'Back to full health right now', max:99, when:p => p.hp < p.max * .6, go:(st, p) => { p.hp = p.max; }},
  {id:'sp', name:'Tempo', text:'Move 10% faster', max:3, go:st => { st.sp *= 1.1; }},
  {id:'cd', name:'Initiative', text:'Your ability is ready 25% sooner', max:3, go:st => { st.cd *= .75; }},
  {id:'hs', name:'Discovered check', text:'Headshots hurt a third more', max:3, when:gun, go:st => { st.hs = (st.hs || 1.5) + .5; }},
  {id:'vamp', name:'En prise', text:'Every kill gives back 4 health', max:3, go:(st, p) => { p.vamp = (p.vamp || 0) + 4; }},
  {id:'pierce', name:'Skewer', text:'Bullets go through one more enemy', max:2, when:gun, go:st => { st.pierce = (st.pierce || 0) + 1; }},
  {id:'fork', name:'Fork', text:'A kill also hits the nearest enemy for 30', max:3, go:(st, p) => { p.fork = (p.fork || 0) + 30; }}
];
const best = () => { const o = lsRead(KEY, {}); return {w:choiceOk(o.w), t:typeof o.t === 'string' && 'pnbrqk'.includes(o.t) && o.t.length === 1 ? o.t : 'q', top:(Array.isArray(o.top) ? o.top : []).filter(x => x && x.s > 0 && NAMES[x.t]).slice(0, 10)}; };
const mats = {};
function matOf(c, glow){ const k = c + (glow ? 'g' : ''); if (!c && !glow) return null; if (!mats[k]){ const m = mats[k] = MAT[HUMAN === 'w' ? 'b' : 'w'].clone(); if (c) m.color.set(c); m.roughness = .5; m.metalness = 0; if (glow) m.emissive = new THREE.Color(0xb07410); } return mats[k]; }

/* ---------- the panel ---------- */
let pick = 'q', built = false, rule = 'all';   // rule: which weapons, see rules.js
const load = () => { pick = best().t; rule = best().w; };
export function againSurvival(){ if (mode !== 'board' || net || NO_MOUSE) return; load(); start(); }   // from the main screen, with the choices of last time
export function openSurvival(){
  if (mode !== 'board' || net || NO_MOUSE) return; load();
  if (!built){ built = true; pieceRow('survMe', 'pnbrqk', t => { pick = t; draw(); }); $('survAr').add(new Option('Surprise me', 'any')); for (const k in EXTRA) $('survAr').add(new Option(EXTRA[k], k)); $('survAr').onchange = e => { setCfg({arena:e.target.value}); }; fillRules($('survW')); $('survW').onchange = e => { rule = e.target.value; lsWrite(KEY, {...best(), t:pick}); draw(); }; $('survGo').onclick = start; $('survLb').onclick = () => { $('surv').hidden = true; openRecord('board', openSurvival); }; $('survFr').onclick = () => { $('surv').hidden = true; openFfa('coop'); }; $('survNo').onclick = () => { $('surv').hidden = true; openModes(); }; }
  draw(); $('surv').hidden = false; $('survGo').focus();
}
function draw(){
  markPick('survMe', pick); $('survMeT').textContent = body(pick); $('survGun').hidden = rule === 'toss' || rule.startsWith('one:'); $('survW').value = rule; $('survWT').hidden = rule === 'all' || rule === 'guns'; gunRow($('survGun'), pick); $('survAr').value = cfg.arena; const top = best().top, box = $('survTop'); box.textContent = '';
  if (!top.length){ const e = document.createElement('li'); e.textContent = 'Nothing yet. The pawns are not impressed.'; e.className = 'none'; box.append(e); }
  for (const r of top.slice(0, 5)){ const e = document.createElement('li'), b = document.createElement('b'); b.textContent = r.s.toLocaleString(); e.append(b, ' wave ' + r.w + ', ' + NAMES[r.t].toLowerCase() + ', ' + r.k + ' down'); box.append(e); }
}

/* ---------- the game ---------- */
let G = null;
const say = (big, small = '', secs = 2.2) => { $('sayT').textContent = big; $('sayS').textContent = small; $('say').hidden = false; G.sayT = secs; };
function start(){
  lsWrite(KEY, {...best(), t:pick}); $('surv').hidden = true; played('surv'); const theme = pickTheme(), w = deal(rule);
  G = {list:[], wave:0, on:false, queue:[], t:0, brk:3, score:0, kills:0, combo:0, comboT:0, spawnT:0, taken:{}, offer:null, clean:true, run:rule === 'all' || rule === 'guns' ? runStart(pick) : null, secs:0, sayT:0, heads:0, hudWas:'', shown:-1};
  enterMode(survival, {seed:Math.floor(Math.random() * 1e9), theme, w}); become(pick, 0, 0, 0, {st:fit(pick, arms(w, pick, myGun(pick))), make:g => fit(pick, arms(w, pick, g))});
  for (let i = 0; i < 60 && !A.nav.free(player.pos.x, player.pos.z); i++) player.pos.set((Math.random() - .5) * 8, 0, (Math.random() - .5) * 8);   // the middle can be a statue
  chunks(PGEO.p || GEO.p, 14); lockPointer(); hud(); say(ruleName(w) || 'Survival', 'Pawns get promoted if you leave them alone for too long.', 3);
}
// how many of what: more every wave, and each a little tougher
export function waveOf(w, more = 1){   // more: for more than one player
  const q = [], n = Math.round(Math.min(36, Math.round(4 + w * 1.7)) * more); for (let i = 0; i < n; i++){ const r = Math.random(); q.push(w >= 4 && r < Math.min(.28, .05 * (w - 2)) ? 'twin' : r > 1 - Math.min(.5, w * .06) ? 'gun' : 'rush'); }
  if (w % 5 === 0) q.splice(Math.floor(n / 3), 0, 'boss'); return q;
}
function spot(){   // somewhere at the side, not right next to the player and out of sight if possible
  let b = null, bs = -1; for (let i = 0; i < 14; i++){ const a = Math.random() * 22 - 11, s = Math.random() < .5 ? -11 : 11, [x, z] = Math.random() < .5 ? [a, s] : [s, a]; if (!A.nav.free(x, z)) continue; const d = Math.hypot(x - player.pos.x, z - player.pos.z), v = Math.min(d, 14) + (A.nav.clear(x, z, player.pos.x, player.pos.z) ? 0 : 5) + Math.random() * 3; if (d > 6 && v > bs){ bs = v; b = [x, z]; } }
  return b || [player.pos.x > 0 ? -11 : 11, player.pos.z > 0 ? -11 : 11];
}
export function makeFoe(sort, w, x, z, more = 1){   // one enemy of wave w. more: a tougher boss, for more than one player
  const S = sort === 'boss' ? {t:BOSS[(w / 5 - 1) % 5], color:0xd9a836, st:null, pts:1500 + w * 100, lv:{spr:.045, see:.45, rate:1.1, strafe:.8}} : SORTS[sort];
  const up = 1 + .05 * (w - 1), st = {...STATS[S.t], ...(sort === 'boss' ? BOSSES[S.t] : S.st)}; st.hp = Math.round(st.hp * (sort === 'boss' ? (1 + (w - 5) * .06) * more : up)); st.dmg *= Math.min(2, 1 + .03 * (w - 1)); st.sp *= Math.min(1.3, 1 + .012 * (w - 1));
  const ch = HUMAN === 'w' ? S.t : S.t.toUpperCase(), h = DUEL_H[S.t] * (sort === 'boss' ? 1.35 : 1);
  const f = mkFighter(ch, false, x, z, 0, S.bite ? 'none' : 'foe', {st, mat:matOf(S.color), lv:S.lv, h, sort, S, born:T, bite:S.bite ? S.bite * Math.min(2, 1 + .03 * (w - 1)) : 0, biteT:0, hop:Math.random() * 3});
  if (S.tall){ const top = f.body.clone(); top.position.y = h * .82; f.mesh.add(top); f.balls = [[h * 1.6, .32, true], [h * 1.2, .5, false], [h * .45, .55, false]]; }
  if (sort === 'boss'){ setBoss(f); f.balls = [[h * .8, .4, true], [h * .45, .7, false]]; $('eName').textContent = 'Promoted ' + NAMES[S.t].toLowerCase(); }
  f.mesh.position.set(x, 0, z); spark(V3(x, 1, z), 0xffe0a0); return f;
}
function spawn(sort, at){ const [x, z] = at || spot(), f = makeFoe(sort, G.wave, x, z); G.list.push(f); return f; }
function fell(f, head){   // one of them is down
  f.dead = true; G.kills++; if (head) G.heads++; G.combo = G.comboT > 0 ? Math.min(8, G.combo + 1) : 0; G.comboT = 3;
  G.score += Math.round((f.S.pts + (head ? 50 : 0)) * (1 + G.combo * .25)); if (player.vamp) player.hp = Math.min(player.max, player.hp + player.vamp);
  breakUp(f, false, player); gone(f); if (f.sort === 'boss'){ setBoss(null); say(NAMES[f.t] + ' down', 'It was only ever a pawn.'); sfx.down(); }
  if (f.sort === 'twin') for (const s of [-.7, .7]) spawn('rush', [clamp(f.pos.x + s, -11, 11), f.pos.z]);
  if (player.fork){ let n = null, nd = 6; for (const e of G.list){ const d = e.pos.distanceTo(f.pos); if (d < nd){ nd = d; n = e; } } if (n){ tracer(V3(f.pos.x, 1, f.pos.z), V3(n.pos.x, 1, n.pos.z), 0x8fd0ff); spark(V3(n.pos.x, 1, n.pos.z), 0x8fd0ff); n.hp -= player.fork; if (n.hp <= 0) fell(n, false); } }
}
function gone(f){ A.sc.remove(f.mesh, f.bub); const i = G.list.indexOf(f); if (i >= 0) G.list.splice(i, 1); }
export function warn(f){ if (f.warned) return; f.warned = true; const m = matOf(f.S.color || 0x8a6a2a, true); f.mesh.traverse(o => { if (o.isMesh && !o.userData.gun && o !== f.mf) o.material = m; }); }   // it starts to glow
function promote(f){
  const at = [f.pos.x, f.pos.z]; gone(f); spawn('queen', at); sfx.alarm(); say('A pawn promoted', 'This one is on you.'); announcer.speak('Promotion', {rare:25});
}
const nip = (p, f) => { hurt(p, f.bite, f); G.clean = false; }, D = new THREE.Vector3(), E = new THREE.Vector3();   // nothing from game.js can be used up here: this file is read first
export function walk(f, p, list, dt, bite){   // the ones without a gun: hop over to p and headbutt it. list: all of them
  A.nav.dir(f.pos, p.pos, D); const d = Math.hypot(p.pos.x - f.pos.x, p.pos.z - f.pos.z); f.biteT -= dt;
  for (const o of list) if (o !== f){ E.set(f.pos.x - o.pos.x, 0, f.pos.z - o.pos.z); const q = E.length(); if (q < 1.15 && q > .001) D.addScaledVector(E, (1.15 - q) / q * 1.3); }   // they don't stand inside each other
  if (d < 1.15) D.set(0, 0, 0);
  if (d < 1.6 && f.biteT <= 0 && p.pos.y < f.h * (f.sort === 'twin' ? 1.8 : .9)){ f.biteT = 1; f.lunge = .25; bite(p, f); }
  if (D.lengthSq() > 1) D.normalize(); f.yaw = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z); phys(f, dt, D, false); hop(f, dt, D.length());
}
export function hop(f, dt, go){   // go: how fast it walks, 0 to 1
  f.hop += dt * 9; f.lunge = Math.max(0, (f.lunge || 0) - dt); f.mesh.position.y = Math.abs(Math.sin(f.hop)) * .16 * Math.min(1, go * 2); f.mesh.rotation.x = f.lunge > 0 ? -Math.sin(f.lunge / .25 * Math.PI) * .7 : -.1; f.mesh.rotation.z = Math.sin(f.hop) * .07;
}
export function threePerks(taken, f){ const ok = PERKS.filter(p => (taken[p.id] || 0) < p.max && (!p.when || p.when(f))), o = []; while (o.length < 3 && ok.length) o.push(ok.splice(Math.floor(Math.random() * ok.length), 1)[0]); return o; }
function offer(){ G.offer = threePerks(G.taken, player); showPerks(G.offer); }   // three upgrades to choose from
export function showPerks(o){
  const box = $('perks'); box.textContent = ''; o.forEach((p, i) => { const c = document.createElement('div'), k = document.createElement('kbd'), b = document.createElement('b'), s = document.createElement('span'); k.textContent = i + 1; b.textContent = p.name; s.textContent = p.text; c.append(k, b, s); box.append(c); }); box.hidden = false;
}
function take(i){
  const p = G.offer && G.offer[i]; if (!p) return; G.taken[p.id] = (G.taken[p.id] || 0) + 1; grow(player, p); G.offer = null; $('perks').hidden = true; G.brk = Math.min(G.brk, 3); sfx.perk(); say(p.name, p.text, 1.6);
}
function hud(){
  const left = G.list.length + G.queue.length, t = G.wave + '|' + G.score + '|' + left + '|' + G.combo + '|' + (G.comboT > 0); if (t === G.hudWas) return; G.hudWas = t;
  $('scoreT').textContent = G.score.toLocaleString(); $('scoreS').textContent = left ? left + ' left' + (G.combo && G.comboT > 0 ? ', x' + (1 + G.combo * .25) : '') : '';
}
const survival = {
  get leaveText(){ return duel.over ? 'Main screen' : 'Give up'; }, live:() => false, pauseText:() => 'The pawns are politely waiting.',
  title:() => G.wave ? 'Wave ' + G.wave : 'Get ready',
  rivals:f => f.isPlayer ? G.list : [player],
  strike(f, tgt, dmg, head, how){
    if (tgt.isPlayer){ hurt(tgt, dmg, f); G.clean = false; return tgt.hp; }
    if (tgt.dead) return 0; hurt(tgt, dmg, f); if (tgt.hp <= 0){ if (!how) counted(player); fell(tgt, head); if (how === 'toss') announcer.speak(TOSS[player.t].die, {rare:45}); } return tgt.hp;
  },
  heat:() => heatOf({hp:player.hp / player.max, wave:G.on ? G.wave : 0}),
  key(n){ if (G.offer) take(n - 1); else swapKey(n - 1); },
  update(dt){
    playerUpdate(player, dt); G.secs += dt; G.comboT -= dt; if (G.sayT > 0 && (G.sayT -= dt) <= 0) $('say').hidden = true;
    if (G.on && !G.queue.length && !G.list.length) cleared();
    if (!G.on){
      if (G.brk <= 0 && !G.offer) next(); else { G.brk -= dt; if (G.brk <= 0 && G.offer) take(0); const s = Math.ceil(G.brk); if (!G.offer && G.wave && s !== G.shown && s > 0 && s <= 3){ G.shown = s; say('Wave ' + (G.wave + 1) + ' in ' + s, '', 1.2); } }
    } else {
      G.spawnT -= dt; if (G.queue.length && G.list.length < CROWD && G.spawnT <= 0){ G.spawnT = Math.max(.4, 1.6 - G.wave * .08); spawn(G.queue.shift()); }
      for (const f of [...G.list]){
        if (f.dead) continue; if (f.bite) walk(f, player, G.list, dt, nip); else { botThink(f, player, dt); }
        const age = T - f.born; if (f.t === 'p'){
          if (age > PROMOTE - WARN) warn(f);
          if (age > PROMOTE && G.list.filter(x => x.sort === 'queen').length < 2) promote(f);
        }
      }
    }
    hud(); if (player.hp <= 0) died();
  },
  leave(){ save(); leaveMode(); }, stop(){ $('say').hidden = $('perks').hidden = true; G.list = []; }
};
function next(){ G.on = true; G.wave++; G.queue = waveOf(G.wave); G.brk = BREAK; G.clean = true; G.spawnT = .4; G.shown = -1; sfx.wave(); say('Wave ' + G.wave, G.wave % 5 === 0 ? 'One of them made it to the last rank.' : ''); }
function cleared(){
  G.on = false;   const plus = 200 * G.wave + (G.clean ? 500 : 0); G.score += plus; player.hp = Math.min(player.max, player.hp + player.max * .35); G.brk = BREAK; sfx.perk();
  say('Wave ' + G.wave + ' cleared', '+' + plus + (G.clean ? ', and not a scratch' : ''), 2.5); offer();
}
function save(){   // returns the place in the list, 0 for none
  if (!G || G.saved || !G.wave) return 0; G.saved = true; if (duel && duel.odd) return 0; const dead = player.hp <= 0 ? 1 : 0; note('surv', {n:1, k:G.kills, d:dead, h:G.heads, s:duel.fired, l:duel.landed, t:G.secs, b:G.wave}, {[pick]:{k:G.kills, d:dead}}); if (!G.score) return 0; runEnd(G.run, G);
  const o = best(), r = {s:G.score, w:G.wave, k:G.kills, t:pick, at:Date.now()}; o.top.push(r); o.top.sort((a, b) => b.s - a.s); o.top.length = Math.min(10, o.top.length); lsWrite(KEY, o); return o.top.indexOf(r) + 1;
}
function died(){
  const was = best().top[0], place = save(), g = G, acc = duel.fired ? Math.round(100 * (duel.landed || 0) / duel.fired) : 0; const by = lastFoe(), end = by ? '\nA ' + NAMES[by.t].toLowerCase() + ' did it. ' + howYouDied(by, 0) : ''; modeOver(false); breakUp(player); $('perks').hidden = $('say').hidden = true;
  const d = duel; setTimeout(() => { if (duel !== d) return;
    showOv(place === 1 ? 'New high score' : 'Overrun', g.score.toLocaleString() + ' points, wave ' + g.wave + '.\n' + g.kills + ' down, ' + g.heads + ' by headshot. ' + acc + '% of your shots hit.' + end + (place === 1 ? (was ? '\nYour old best was ' + was.s.toLocaleString() + '.' : '') : was ? '\nYour best is ' + was.s.toLocaleString() + '.' : '') + (g.wave <= 2 ? '\nThey were pawns. Just so you know.' : ''), 'Again', start, {text:'Change piece', fn:() => { leaveMode(); openSurvival(); }}); }, 1500);
}
