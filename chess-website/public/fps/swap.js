import { $, A, T, ARMS, gunNo, gunMesh, cam, cfg, duel, net, player, mode, sfx, keyName, mkGun } from './game.js';
import { ONE, TOSS } from './arms.js';
import { arms, swaps, throwing } from './rules.js';
/* FPS Chess: carrying every gun of your piece, and the little list of them above the ammo.
   Keys 1, 2, 3 or the wheel change guns. Every gun keeps its own magazine, and one that is put away does not reload itself.
   Not in One shot, not for zombies, and only if whoever set this up allows it: duel.w, see rules.js.
   The others are told which gun you hold, because whoever hosts checks your hits against it (hits() in mods.js).
   Nothing at the top level here may use game.js. */
export const SWAP = .55;   // seconds before the next gun can fire. What was left to wait on the old one still counts, so swapping never shoots faster
export const kit = f => !!duel && !!f && !f.sort && !f.st.fix && !f.st.reach && !f.st.run && f.st !== ONE, canSwap = f => kit(f) && swaps(duel.w) && !duel.drill, canToss = f => kit(f) && throwing(duel.w) && !duel.drill;   // kit: a piece with its own things. The other two: may it change guns here, and throw?
export function grow(f, p){ p.go(f.st, f); (f.got = f.got || []).push(p); }   // an upgrade. It counts for every gun, so it is remembered
function numbers(f, g){   // what gun g does in these hands
  const st = f.make ? f.make(g) : arms(duel.w, f.t, g); if (!f.got) return st; const own = {...st}, nobody = {hp:1, max:1}; for (const p of f.got) p.go(own, nobody); return own;
}
export function swapTo(f, g, told){   // told: another computer says so, or true when nobody has to hear it
  if (!canSwap(f) || f.hp <= 0 || duel.over || g !== gunNo(f.t, g) || g === f.g) return false;
  const bag = f.bag = f.bag || []; bag[f.g] = {ammo:f.ammo, pace:f.pace}; const n = bag[g] || {}, st = f.st = numbers(f, g); f.g = g; f.ammo = Math.min(n.ammo ?? st.mag, st.mag); f.pace = n.pace;
  f.rl = f.spin = f.boltT = 0; f.cd = Math.max(f.cd, SWAP); f.upT = T + SWAP; mkGun(f); if (f.isPlayer) sfx.swap();
  if (!told){ if (duel.mode){ if (duel.mode.swap) duel.mode.swap(f, g); } else if (net) net.send({t:'gun', g}); } return true;
}
export const swapKey = n => !!player && swapTo(player, n);
export function swapTurn(d){ if (player && canSwap(player)){ const n = ARMS[player.t].length; swapTo(player, (player.g + d + n) % n); } }   // the wheel
export function spare(f){   // a bot that ran dry: which of its other guns still has something in it, or -1
  const l = ARMS[f.t].map((_, g) => g).filter(g => g !== f.g && !(f.bag && f.bag[g] && f.bag[g].ammo <= 0)); return l.length ? l[Math.floor(Math.random() * l.length)] : -1;
}
let was = '', ready = false;
export function kitHud(){   // every frame. In practice 1 to 6 change the piece, so there the guns have no numbers
  const box = $('kit'), on = mode === 'duel' && !!A && (canSwap(player) || canToss(player)) && player.hp > 0 && !player.dead && !duel.over; $('duel').classList.toggle('bare', !!player && !!player.st.none); if (!on){ if (was){ was = ''; box.textContent = ''; } return; }
  const l = canSwap(player) ? ARMS[player.t] : [], o = TOSS[player.t], k = [player.t, !!duel.range, player.g, canToss(player), cfg.keys.toss, ...l.map((s, g) => bagEmpty(g))].join();
  if (k !== was){
    was = k; box.textContent = ''; const line = (key, text, cls) => { const d = document.createElement('div'), b = document.createElement('kbd'); b.textContent = key; d.append(text); if (key) d.append(b); d.className = cls; box.append(d); return d; };
    l.forEach((s, g) => line(duel.range ? '' : g + 1, s.gun, g === player.g ? 'on' : bagEmpty(g) ? 'dry' : '')); if (canToss(player)) line(keyName(cfg.keys.toss), o.name, 'toss').append(document.createElement('i')); ready = null;
  }
  if (!canToss(player)) return; const d = box.lastChild, q = Math.max(0, player.tossT), r = q <= 0; if (r !== ready){ if (r && ready === false) sfx.scope(); ready = r; d.classList.toggle('on', r); } d.lastChild.style.width = r ? '0' : Math.round(100 - q / pause(player) * 100) + '%'; if (player.st.none && gunMesh) gunMesh.children[0].visible = q < .35 || q > pause(player) - .08;
}
const bagEmpty = g => g !== player.g && !!player.bag && !!player.bag[g] && player.bag[g].ammo <= 0;
export const pause = f => (f.st.none ? TOSS[f.t].only * f.st.rate * f.st.rl : TOSS[f.t].cd) / (f.st.often || 1);   // seconds between two throws
export function kitHow(f){
  const l = []; if (canSwap(f)) l.push(ARMS[f.t].map((_, g) => g + 1).join(', ') + ' or the wheel change guns'); if (canToss(f)) l.push((f.st.none ? 'Click or ' : '') + keyName(cfg.keys.toss) + ' throws a ' + TOSS[f.t].one); return l.length ? ' ' + l.join(', ') + '.' : '';
}
