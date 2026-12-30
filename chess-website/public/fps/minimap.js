import { $, A, cfg, clamp } from './game.js';
/* Blunderground: the small map in the corner, on the three big maps only. It shows the walls, the flags, yourself, your own team, and what your team
   pointed at. NEVER an enemy, not even one you are looking at: there is nothing in here that knows about them. ffa.js hands over what may be shown.
   Somebody who watches gets the map and the flags, and only the player their camera is behind.
   Your own base is at the bottom. Without teams the map is the way it was built. */
const W = 176, GAP = .1;   // GAP: seconds between two drawings
let was = null, still = null, t = 0, flip = 1, scale = 1;
function base(turn, dpr){   // the part that doesn't change
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = W * dpr; x.scale(dpr, dpr); x.fillStyle = '#0b1322c8'; x.fillRect(0, 0, W, W); x.translate(W / 2, W / 2); x.scale(turn * scale, turn * scale);
  for (const b of [...A.boxes].filter(b => !b.exp && !b.small).sort((a, b) => a.h - b.h)){ const k = clamp(b.h / 4, .25, 1); x.fillStyle = 'rgba(' + [150, 172, 200].map(v => Math.round(v * (.45 + k * .55))).join() + ',.9)'; x.fillRect(b.x - b.hx, b.z - b.hz, b.hx * 2, b.hz * 2); }
  return c;
}
/* o: {turn: -1 when your base is on the other side, me: yourself or null, mates: [{pos, col, dead}], flags: [{n, x, z, col, on}], marks: [{x, z, col}]} */
export function mapStep(dt, o){
  const c = $('smap'), on = !!(A && A.big && cfg.map && o); if (c.hidden === on){ c.hidden = !on; $('duel').classList.toggle('mapped', on); } if (!on) return; if ((t -= dt) > 0 && was === A) return; t = GAP;
  const dpr = Math.min(2, devicePixelRatio || 1); if (was !== A || flip !== o.turn || c.width !== W * dpr){ was = A; flip = o.turn; scale = W / (A.half * 2 + 1); c.width = c.height = W * dpr; still = base(flip, dpr); }
  const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.drawImage(still, 0, 0); x.scale(dpr, dpr); x.translate(W / 2, W / 2); const X = p => p.x * flip * scale, Z = p => p.z * flip * scale;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 11px Bahnschrift,"Segoe UI",system-ui,sans-serif';
  for (const f of o.flags){ x.beginPath(); x.arc(X(f), Z(f), 8, 0, 7); x.fillStyle = f.col; x.globalAlpha = f.on ? 1 : .55; x.fill(); x.globalAlpha = 1; x.lineWidth = 1.5; x.strokeStyle = '#000a'; x.stroke(); x.fillStyle = '#0b1322'; x.fillText(f.n, X(f), Z(f) + .5); }
  for (const m of o.marks){ x.beginPath(); x.arc(X(m), Z(m), 5.5, 0, 7); x.lineWidth = 2; x.strokeStyle = m.col; x.stroke(); x.beginPath(); x.arc(X(m), Z(m), 1.6, 0, 7); x.fillStyle = m.col; x.fill(); }
  for (const f of o.mates) arrow(x, X(f.pos), Z(f.pos), f.yaw, f.col, 5); if (o.me) arrow(x, X(o.me.pos), Z(o.me.pos), o.me.yaw, '#fff', 6.5);
}
function arrow(x, a, b, yaw, col, r){   // where somebody is, and which way they look
  x.save(); x.translate(a, b); x.rotate(-yaw + (flip < 0 ? Math.PI : 0)); x.beginPath(); x.moveTo(0, -r * 1.35); x.lineTo(r * .85, r * .8); x.lineTo(0, r * .35); x.lineTo(-r * .85, r * .8); x.closePath(); x.fillStyle = col; x.strokeStyle = '#000c'; x.lineWidth = 2; x.stroke(); x.fill(); x.restore();
}
export const mapOff = () => { const c = $('smap'); if (c) c.hidden = true; $('duel').classList.remove('mapped'); was = still = null; };
export const baseTurn = tm => tm === 0 ? -1 : 1;   // which way round: the first team starts at the far side
