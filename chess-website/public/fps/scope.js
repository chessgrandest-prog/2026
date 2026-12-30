import * as THREE from 'three';
import { $, duel, mode, paused, player, cfg, sfx, gunMesh, keyName } from './game.js';
/* FPS Chess: looking through the scope. A gun has one when it has a scope number in arms.js: how many times bigger everything gets.
   Only the view and your own walking change, never what a shot does. The others are told that you look through it, for the glint.
   game.js and this file import each other, so nothing at the top level here may use game.js. */
export const SLOW = .5;   // how fast you walk while you look through it
let want = false, k = 0, on = false, who = null;   // want: you asked for it, k: 0 not at all to 1 all the way, on: the scope is in front of your eye
const can = () => !!player && !!player.st.scope && mode === 'duel' && !paused && !!duel && !duel.over && !player.dead && !player.man && !(player.rl > 0);   // reloading takes it down for a moment
export function scopeKey(down){   // the key or the button went down or up
  if (cfg.zhold === 'toggle'){ if (down) want = !want; } else want = down;
}
export const scopeOff = () => { want = false; };
export const scopeMag = () => 1 + ((player && player.st.scope || 1) - 1) * k;   // how much bigger everything is right now
export function lens(fov){ const m = scopeMag(); return m === 1 ? fov : Math.atan(Math.tan(fov * Math.PI / 360) / m) * 360 / Math.PI; }
export function stepScope(dt){   // once per frame, before the picture is drawn
  if (player !== who || paused || mode !== 'duel'){ who = player; want = false; }
  const y = want && can(); k = y ? Math.min(1, k + dt * 7) : can() ? Math.max(0, k - dt * 9) : 0; const now = k > .45; if (player) player.scoped = now; if (now === on) return; on = now;
  if (on) sfx.scope(); $('scope').hidden = !on; $('duel').classList.toggle('zoomed', on); if (gunMesh && mode === 'duel' && !(duel && duel.over)) gunMesh.visible = !on && !(player && player.man);
}
export const abKeys = () => {   // the line under your ability: what its keys are, and the scope's if you have one
  const r = !player.st.scope || cfg.rclick === 'ability'; return ' (' + keyName(cfg.keys.ab) + (r ? ' or right click' : '') + ')' + (player.st.scope ? '. Scope (' + keyName(cfg.keys.scope) + (r ? '' : ' or right click') + ')' : '');
};

/* ---------- the glint: whoever has you in their scope gives themselves away. Walls hide it ---------- */
const NEAR = 6, CONE = .16;   // from how far away you see it, and how straight at you they have to look (radians)
export const aiming = f => f.isPlayer ? !!f.scoped : f.net ? !!f.net.sc : !!f.st.scope && f.ai.seen > .1 && !(f.rl > 0);   // bots have no scope, but a rifle that has found somebody glints all the same
let star = null;
function starMat(){
  if (star) return star; const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 64; const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, '#fff'); g.addColorStop(.18, '#dff3ffcc'); g.addColorStop(.45, '#8fd0ff33'); g.addColorStop(1, '#8fd0ff00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#fff'; for (const [w, h] of [[31, 1.6], [1.6, 31]]){ x.beginPath(); x.moveTo(32 - w, 32); x.lineTo(32, 32 - h); x.lineTo(32 + w, 32); x.lineTo(32, 32 + h); x.fill(); }
  return star = new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, fog:false});
}
export function glints(list, t){   // list: your enemies
  for (const f of list){
    const dx = player.pos.x - f.pos.x, dz = player.pos.z - f.pos.z, d = Math.hypot(dx, dz), see = !!f.mesh && !f.dead && d > NEAR && aiming(f) && Math.abs(((Math.atan2(-dx, -dz) - f.yaw + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI) < CONE;
    if (see && !f.star){ f.star = new THREE.Sprite(starMat()); f.star.userData.keep = true; f.star.position.set(.32, f.h * .5 + .12, -.5); f.star.renderOrder = 6; f.mesh.add(f.star); }
    if (f.star){ f.star.visible = see; if (see) f.star.scale.setScalar(Math.min(3, .7 + d * .07) * (1 + .25 * Math.sin(t * 9 + d))); }
  }
}
