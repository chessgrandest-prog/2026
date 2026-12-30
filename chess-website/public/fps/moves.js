import * as THREE from 'three';
import { $, A, T, V3, cfg, cam, K, duel, net, player, paused, gunMesh, dress, ownLook, cast, clamp, ear, sfx, strike, rivals, markHit, shook, redraw, keyName, calm } from './game.js';
import { ONE } from './arms.js';
import { ownRig } from './rigs.js';
/* Blunderground, everything a piece can do that isn't shooting: crouch, slide, shove and taunt. It works the same for you, for bots and for people on another computer.

   f.duck   it wants to be low          f.low    how low it is right now, 0 to 1 (eased). Everything that asks how tall somebody is multiplies by squash(f)
   f.slideT seconds of sliding left     f.shoveT when it may shove again     f.hitT seconds left of the shove you can see      f.tauntT, f.tauntK: which taunt, and how long still
   Somebody on another computer sends what they are doing as bits (flagsOf), and takeFlags() puts it on their piece here.
   Whoever is hit by a shove works out for themselves where they fly, because everybody moves their own piece.
   Changing SHOVE or SLIDE: look at steady() and hits() in mods.js too, or honest players are taken for cheats. Nothing at the top level here may use game.js. */
export const SHOVE = {reach:2.35, dmg:12, wait:1.1, push:13, up:2.6, cone:.55}, SLIDE = {len:.7, wait:1.8, fast:1.8, slow:.65};   // push: metres a second it sends you off with. fast, slow: the speed at both ends of a slide, 1 is walking
const LOW = .44, DUCK = .5;   // LOW: how much shorter somebody is who crouches. DUCK: how fast you walk then
export const TAUNTS = [{name:'Tip over', s:1.9}, {name:'Spin', s:1.3}, {name:'Offer a draw', s:1.7}], TAUNT_WAIT = 2.5;
export const newMoves = () => !net || net.v >= 14, squash = f => 1 - LOW * (f.low || 0), EYE = 1.6;
export const eyeOf = f => (EYE - (EYE - .92) * (f.low || 0)) * (f.size || 1);   // how high you look from

/* ---------- crouching and sliding ---------- */
let armed = false, held = false, on = false;   // armed: the key went down and hasn't been used for a slide yet. on: crouching, when the key works as a switch
export const duckKey = down => { if (down && !held){ armed = true; if (cfg.chold === 'toggle') on = !on; } held = down; }, duckOff = () => { on = held = armed = false; };
export function duckNow(f, d, dt, ground){   // the player, every frame. d: where they walk
  const want = !paused && newMoves() && !f.man && !f.ride && !f.st.reach && !f.prop && (cfg.chold === 'toggle' ? on : !!K[cfg.keys.duck]); f.ranT = d.lengthSq() > 0 ? (f.ranT || 0) + dt : 0;
  if (armed && want && ground && f.ranT > .12){ if (slide(f, d)) armed = false; } if (!held && cfg.chold !== 'toggle') armed = false; f.duck = want;
}
export function slide(f, d){   // d: which way
  if ((f.slideAt || 0) > T || f.legs > T || f.stone > T || f.scoped || !newMoves() || d.lengthSq() < .01) return false; f.slideAt = T + SLIDE.wait; f.slideT = SLIDE.len; f.slideD = d.clone().setY(0).normalize(); sfx.slide(f.isPlayer ? null : ear(f.pos)); return true;
}
export const pace = f => f.slideT > 0 ? SLIDE.slow + (SLIDE.fast - SLIDE.slow) * f.slideT / SLIDE.len : f.duck ? DUCK : 1;   // times the speed it walks at. Sprinting makes a slide a little faster, not twice as fast
export const sprints = f => f.sprintT > 0 ? f.slideT > 0 ? 1.2 : 1.8 : 1, slideDir = (f, dir) => f.slideT > 0 ? f.slideD : dir;
export function settle(f, dt){   // every frame, also for somebody on another computer
  const to = f.net ? f.net.lo ? 1 : 0 : f.duck || f.slideT > 0 ? 1 : 0; f.low = (f.low || 0) + (to - (f.low || 0)) * Math.min(1, dt * 15); if (f.low < .005) f.low = 0;
  if (f.slideT > 0) f.slideT -= dt; if (f.hitT > 0) f.hitT -= dt; if (f.tauntT > 0) f.tauntT -= dt;
}

/* ---------- what it looks like: the last word on how the body stands, after phys() has put it in its place ---------- */
const bump = x => Math.sin(clamp(x, 0, 1) * Math.PI), soft = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export function pose(f){
  const m = f.mesh; if (!m || f.prop || f.st.reach || f.bite) return; const low = f.low || 0, sl = f.net ? f.net.sl : f.slideT > 0, tk = f.tauntT > 0 ? f.tauntK : 0, busy = low || sl || f.hitT > 0 || tk; if (!busy && !f.posed) return; f.posed = !!busy;
  f.slid = (f.slid || 0) + ((sl ? 1 : 0) - (f.slid || 0)) * .25; if (f.slid < .01) f.slid = 0; else f.posed = true; let x = f.slid * .5, y = 0, z = 0, up = 0;
  if (f.hitT > 0){ const k = bump(f.hitT / .28); x += .75 * k; m.position.x -= Math.sin(f.yaw) * .5 * k; m.position.z -= Math.cos(f.yaw) * .5 * k; }   // base first
  if (tk){ const s = TAUNTS[tk - 1].s, q = 1 - f.tauntT / s; if (tk === 1){ const k = q < .25 ? (q / .25) ** 2 : q > .8 ? 1 - soft((q - .8) / .2) : 1 + bump((q - .25) / .16) * (q < .41 ? -.12 : 0); z = -k * 1.5; up = Math.min(1, k) * .3; } else if (tk === 2){ y = soft(q) * Math.PI * 8; up = bump(q) * .35; } else x -= .55 * bump(q * 2 % 1) * (q < 1 ? 1 : 0); }
  const k = squash(f); if (f.body){ f.fat = f.fat || f.body.scale.x; f.body.scale.set(f.fat * (1 + low * .13), f.fat * k, f.fat * (1 + low * .13)); }
  if (f.gun) f.gun.position.y = f.h * .5 * (1 - low * .36); if (f.mf) f.mf.position.y = f.h * .5 * (1 - low * .36); if (f.tag) f.tag.position.y = f.h * k + .28; m.position.y += up; m.rotation.set(x, f.yaw + y, z);
}

/* ---------- shoving ---------- */
export const shoveDmg = f => f.st.hs === ONE.hs && f.st.dmg === ONE.dmg ? ONE.dmg : SHOVE.dmg + (f.heavy || 0);   // One shot: one hit is enough, whatever you hit with
export const canShove = f => newMoves() && !(f.shoveT > T) && f.hp > 0 && !f.dead && !f.man && !f.ride && !f.st.reach && !f.prop && !f.bite && !(f.fluff > T) && !duel.over;
export function shove(f){   // hits everybody right in front of f
  if (!canShove(f)) return false; f.shoveT = T + SHOVE.wait; f.hitT = .28; f.tauntT = 0; f.cd = Math.max(f.cd, .3); if (f.safeT > 0) f.safeT = 0; sfx.shove(f.isPlayer ? null : ear(f.pos)); if (f.isPlayer) swingBase(f);
  const fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw), dmg = shoveDmg(f); let n = 0;
  for (const t of [...rivals(f)]){
    const x = t.pos.x - f.pos.x, z = t.pos.z - f.pos.z, d = Math.hypot(x, z); if (d > SHOVE.reach * (f.st.giant ? 1.4 : 1) + (t.h > 2.2 || t.st.giant ? .5 : 0) || Math.abs(t.pos.y - f.pos.y) > 1.5 || (d > .7 && (x * fx + z * fz) / d < SHOVE.cone)) continue;
    const o = V3(f.pos.x, f.pos.y + .7, f.pos.z), w = V3(x, t.pos.y + .5 - f.pos.y - .7 + .2, z); if (cast(o, w.normalize(), []).wall < d - .35) continue;
    n++; const at = V3(t.pos.x - x / (d || 1) * .4, t.pos.y + t.h * .4, t.pos.z - z / (d || 1) * .4); sfx.thud(f.isPlayer ? null : ear(t.pos)); const left = strike(f, t, dmg, false, 'shove'); if (!t.net && !(duel.mode && duel.mode.pushes)) knock(t, f); if (f.isPlayer){ shook.v = Math.max(shook.v, .3); markHit(t, dmg, false, at, left); }
    if (duel.over || n > 2) break;
  }
  if (f.isPlayer){ duel.fired = (duel.fired || 0) + 1; if (n) duel.landed = (duel.landed || 0) + 1; }
  if (duel.mode){ if (duel.mode.act) duel.mode.act(f, 0); } else if (net && f.isPlayer) net.send({t:'act', k:0}); redraw(); return true;
}
export function knock(t, by){   // t flies away from by. Only where t is moved: your own piece, or a bot that lives here
  if (!t || !by || t.man) return; t.ride = null; const x = t.pos.x - by.pos.x, z = t.pos.z - by.pos.z, d = Math.hypot(x, z) || 1, k = SHOVE.push * (t.sort === 'boss' || t.st.giant ? .35 : 1); t.imp.x += x / d * k; t.imp.z += z / d * k; t.vy = Math.max(t.vy, SHOVE.up); t.slideT = 0; if (t.isPlayer) shook.v = Math.max(shook.v, .6);
}
let base = null, baseT = 0;   // your own piece, swung at them feet first
function swingBase(f){ if (base) cam.remove(base); base = ownLook(f); base.traverse(o => { o.userData.keep = true; }); baseT = .3; cam.add(base); stepBase(0); }
export function stepBase(dt){
  if (!base) return; baseT -= dt; if (baseT <= 0 || !A || !player || player.dead){ cam.remove(base); base = null; return; } const q = 1 - baseT / .3, k = bump(q), h = player.h;
  base.position.set(.16, -.62 + k * .34, -.35 - k * .75); base.rotation.set(1.15 + k * .4, 0, .12); base.scale.setScalar(.62); if (h > 1.8) base.position.y -= .06; redraw();
}
export const dropBase = () => { if (base) cam.remove(base); base = null; };

/* ---------- taunting. You see yourself from behind while it lasts, and so does everybody with a gun ---------- */
const NO = ['No.', 'Declined.', 'I\u2019m winning.', 'Resign.', 'After you.', 'Fine. Kidding.', 'Ask my lawyer.', 'You wish.', 'Draw what? Blood?'];
export function taunt(f, k){   // k: 1 to 3
  if (!newMoves() || !TAUNTS[k - 1] || f.tauntT > 0 || (f.tauntAt || 0) > T || f.hp <= 0 || f.dead || f.man || f.ride || f.st.reach || f.prop || f.stone > T || duel.over) return false;
  f.tauntAt = T + TAUNTS[k - 1].s + TAUNT_WAIT; if (f.isPlayer) scene(f); act(f, k); if (duel.mode){ if (duel.mode.act) duel.mode.act(f, k); } else if (net && f.isPlayer) net.send({t:'act', k});
  if (f.isPlayer && k === 3 && !net && duel && !duel.mode && !duel.range){ const d = duel; setTimeout(() => { const b = d === duel && !d.over && rivals(player)[0]; if (b) speech(b, NO[Math.floor(Math.random() * NO.length)], 1.8); }, 1100); }   // bots don't take draws
  return true;
}
export function act(f, k){   // f does something you can see: 0 is a shove, 1 to 3 a taunt. Also called for people on other computers
  if (!f || !A || f.dead) return; if (!k){ f.hitT = .28; return; } if (!TAUNTS[k - 1]) return; f.tauntK = k; f.tauntT = TAUNTS[k - 1].s; f.tauntAt = Math.max(f.tauntAt || 0, T + f.tauntT); const e = f.isPlayer ? null : ear(f.pos);
  if (k === 1) sfx.tip(e); else if (k === 2) sfx.spin(e); else { sfx.offer(e); speech(f, 'Draw?', 1.7); } redraw();
}
function scene(f){ if (!f.mesh) dress(f, ownRig()); f.mesh.visible = true; f.mesh.position.copy(f.pos); f.mesh.rotation.y = f.yaw; f.shown = true; }
const at = new THREE.Vector3(), dir = new THREE.Vector3();
export function tauntCam(f, dt){   // the player's camera, after eyes() has put it in their head. True while it is behind them
  const go = f.tauntT > 0 && !duel.over; f.away = clamp((f.away || 0) + (go ? dt * 5 : -dt * 7), 0, 1); if (f.away <= 0){ if (f.shown){ f.shown = false; if (f.mesh) f.mesh.visible = false; if (gunMesh) gunMesh.visible = !f.man && !f.scoped; } return false; }
  const k = calm.matches ? (go ? 1 : 0) : soft(f.away); if (gunMesh) gunMesh.visible = false; if (f.mesh) f.mesh.visible = k > .12; at.set(f.pos.x, f.pos.y + 1.5, f.pos.z); dir.set(0, .28, 1).applyEuler(cam.rotation).normalize(); const far = Math.min(3.4, Math.max(.3, cast(at, dir, []).wall - .3)); cam.position.addScaledVector(dir, far * k); cam.position.y = Math.max(.35, cam.position.y); return true;
}
let menuT = 0;   // the little list: 1, 2, 3
export function tauntKey(){ if (!newMoves() || !player || player.dead || player.st.reach || duel.over) return; if (menuT > 0) return tauntPick(1 + Math.floor(Math.random() * 3)); menuT = 4; const box = $('taunts'); box.replaceChildren(...TAUNTS.map((t, i) => { const d = document.createElement('div'), k = document.createElement('kbd'); k.textContent = i + 1; d.append(k, t.name); return d; }), Object.assign(document.createElement('small'), {textContent:keyName(cfg.keys.taunt) + ' again: surprise them'})); box.hidden = false; }
export function tauntPick(n){ if (menuT <= 0) return false; menuT = 0; $('taunts').hidden = true; if (n >= 1 && n <= 3) taunt(player, n); return n <= 3; }
export function stepTaunts(dt){ if (menuT > 0 && (menuT -= dt) <= 0) $('taunts').hidden = true; stepSpeech(dt); stepBase(dt); }
export function dropMoves(){ menuT = 0; $('taunts').hidden = true; bubbles.length = 0; dropBase(); duckOff(); }

/* ---------- a word over somebody's head ---------- */
let bubbles = [];
export function speech(f, text, s = 1.8){
  if (!A || !f || (!f.mesh && !f.isPlayer)) return; for (const b of bubbles) if (b.f === f) b.t = 0; const c = document.createElement('canvas'), x = c.getContext('2d'), font = '700 40px Bahnschrift,"Segoe UI",system-ui,sans-serif'; x.font = font; const w = Math.ceil(x.measureText(text).width) + 48; c.width = w; c.height = 84; x.font = font;
  x.fillStyle = '#fffdf4'; x.strokeStyle = '#0b1322'; x.lineWidth = 5; x.beginPath(); x.roundRect(4, 4, w - 8, 58, 18); x.fill(); x.stroke(); x.beginPath(); x.moveTo(w / 2 - 12, 60); x.lineTo(w / 2, 80); x.lineTo(w / 2 + 12, 60); x.fill(); x.stroke(); x.fillRect(w / 2 - 11, 54, 22, 9); x.fillStyle = '#0b1322'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, 35);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const q = new THREE.Sprite(new THREE.SpriteMaterial({map:t, transparent:true, depthWrite:false, fog:false})); q.scale.set(w / 84 * .52, .52, 1); q.center.set(.5, 0); q.renderOrder = 7; q.userData.keep = true; A.sc.add(q); bubbles.push({f, q, t:s, A}); stepSpeech(0);
}
function stepSpeech(dt){
  for (let i = bubbles.length - 1; i >= 0; i--){ const b = bubbles[i]; b.t -= dt; if (b.t <= 0 || b.A !== A || b.f.dead || b.f.hp <= 0){ if (b.A === A) A.sc.remove(b.q); b.q.material.map.dispose(); b.q.material.dispose(); bubbles.splice(i, 1); continue; } b.q.position.set(b.f.pos.x, b.f.pos.y + b.f.h * squash(b.f) + .42, b.f.pos.z); b.q.material.opacity = Math.min(1, b.t * 5); redraw(); }
}

/* ---------- what the others are told, 20 times a second ---------- */
export const flagsOf = f => (f.net ? f.net.lo : f.duck || f.slideT > 0) ? 8 + ((f.net ? f.net.sl : f.slideT > 0) ? 16 : 0) : 0;   // in with shield 1, reload 2, scope 4
export function takeFlags(n, v){ n.lo = v & 8; n.sl = v & 16; }
