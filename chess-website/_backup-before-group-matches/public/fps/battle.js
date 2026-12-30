import * as THREE from 'three';
import { A, T, cam, clamp, mkFighter, botThink, phys, hurt, breakUp, sees, cast } from './game.js';
/* Blunderground, the fight behind the main screen: three white pieces against three black ones, and a camera that drifts around them.
   game.js runs it in an arena of its own (see "the main screen" there), so nothing here is a match: no player, no sound, no score.
   The six pieces are made once and get up again, so leaving the page open for hours costs no memory. */
const LV = {spr:.05, see:.35, rate:1.1, strafe:.7, lag:.2, settle:.4, wit:.8}, DOWN = 2.4, CUT = 13;   // DOWN: seconds a piece stays down. CUT: seconds between two camera positions
let list = [], turn = 0, far = 9, up = .3, lift = .3, reach = 9, cutT = 0; const eye = new THREE.Vector3(), aim = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3();
const alive = f => !f.dead, foes = f => list.filter(o => alive(o) && o.side !== f.side), OPEN = new THREE.Vector3();
export const battle = {
  rivals:foes, everyone:() => list.filter(alive),
  strike(f, tgt, dmg){ if (tgt.dead) return 0; hurt(tgt, dmg, f); if (tgt.hp <= 0){ tgt.dead = true; tgt.wait = DOWN; breakUp(tgt); } return tgt.hp; }
};
function place(f){   // on its own side, and where nobody is looking if there is such a place
  for (let i = 0; i < 24; i++){ const x = Math.random() * 20 - 10, z = (f.side ? -1 : 1) * (4 + Math.random() * 6.5); if (!A.nav.free(x, z)) continue; f.pos.set(x, 0, z); if (i > 12 || !foes(f).some(o => sees(o, f))) break; }
  Object.assign(f, {hp:f.max, dead:false, vy:0, ammo:f.st.mag, rl:0, cd:.4, shieldT:0, sprintT:0}); f.imp.set(0, 0, 0); f.ai = {t:0, s:1, seen:0, look:0}; f.mesh.visible = true; f.mesh.position.copy(f.pos);
}
export function battleStart(){
  const all = [...'pnbrqk'].sort(() => Math.random() - .5); list = [];
  all.forEach((t, i) => { const side = i % 2, f = mkFighter(side ? t : t.toUpperCase(), false, 0, 0, 0, 'factory', {side, lv:LV, g:Math.floor(Math.random() * 3)}); f.dead = true; list.push(f); }); for (const f of list) place(f);
  cutT = 0; aim.set(0, 1, 0); frame(0);
}
export function battleStep(dt){
  for (const f of list){
    if (f.dead){ if ((f.wait -= dt) <= 0) place(f); continue; }
    if ((f.ai.look = (f.ai.look || 0) - dt) <= 0 || !f.ai.at || f.ai.at.dead){ f.ai.look = .7; let b = null, bs = 1e9; for (const o of foes(f)){ const d = o.pos.distanceTo(f.pos) * (sees(f, o) ? 1 : 2.2); if (d < bs){ bs = d; b = o; } } f.ai.at = b; }
    if (f.ai.at) botThink(f, f.ai.at, dt); else phys(f, dt, OPEN, false);
  }
  frame(dt);
}
const look = (t, h) => dir.set(Math.sin(t) * Math.cos(h), Math.sin(h), Math.cos(t) * Math.cos(h));
function clear(t){ let h = up; while (h < 1.2 && cast(aim, look(t, h), []).wall < far * .85) h += .14; return h; }   // how high the camera has to go to see over whatever is in the way
function frame(dt){   // the camera: around the two who are closest to each other, with a cut now and then
  let a = null, b = null, bs = 1e9; for (const f of list) if (alive(f)) for (const o of foes(f)){ const d = f.pos.distanceTo(o.pos); if (d < bs){ bs = d; a = f; b = o; } }
  if (a) to.copy(a.pos).add(b.pos).multiplyScalar(.5).setY(.9); const cut = (cutT -= dt) <= 0;
  if (cut){ cutT = CUT; far = 6.5 + Math.random() * 3.5; up = .22 + Math.random() * .3; aim.copy(to); let best = 9; for (let i = 0; i < 7; i++){ const t = Math.random() * 6.283, h = clear(t); if (h < best){ best = h; turn = t; } } }   // the side with the freest view
  else aim.lerp(to, 1 - Math.exp(-.9 * dt));
  turn += dt * .07; const h = clear(turn), e = cut ? 1 : 1 - Math.exp(-1.6 * dt); lift += (h - lift) * e; reach += (clamp(cast(aim, look(turn, lift), []).wall - .4, 4, far) - reach) * e;
  eye.copy(aim).addScaledVector(look(turn, lift), reach); eye.set(clamp(eye.x, -10.4, 10.4), clamp(eye.y, 1.6, 6), clamp(eye.z, -10.4, 10.4));
  if (cut) cam.position.copy(eye); else cam.position.lerp(eye, 1 - Math.exp(-2.2 * dt)); cam.lookAt(aim.x, aim.y - .5, aim.z);   // a little low, because the cards cover the bottom
}
