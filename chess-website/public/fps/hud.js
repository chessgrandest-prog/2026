import { $, A, T, NAMES, cfg, cam, cast, clamp, duel, mode, net, player, rivals, V3 } from './game.js';
import { room } from './ffa.js';
import { foeCol } from './colors.js';
/* Blunderground, what is on the screen during a fight: how big it is, your health, the crosshair that reacts, what killed you, the pictures in the kill feed,
   the frame rate and the connection bars. The markup is in fps.html (#duel), the settings are on the page "Fight screen".
   game.js and this file import each other, so nothing at the top level here may use game.js. */

/* ---------- how big: everything in #duel that carries text has zoom:var(--h) in fps.html ---------- */
export function sizeHud(){   // it grows with the window, and with the slider on top of that
  const u = clamp(Math.min(innerHeight / 700, innerWidth / 1250), .72, 1.7), set = (k, v) => document.documentElement.style.setProperty(k, v); set('--h', (u * cfg.hud / 100).toFixed(3)); set('--hr', (u * Math.min(100, cfg.hud) / 100).toFixed(3)); set('--foe', foeCol());   // --hr: the scoreboard never gets bigger than usual, or eight players would cover your guns
}

/* ---------- your health ---------- */
let hpWas = '', nearWas = null, outWas = null;
export const NEAR_DEAD = .3;
export function healthHud(){   // every frame
  const hp = Math.max(0, Math.ceil(player.hp)), key = hp + '/' + Math.round(player.max), out = !duel.range && (duel.over || !!player.dead || player.hp <= 0), near = !out && !duel.range && hp / player.max <= NEAR_DEAD;
  if (key !== hpWas){ hpWas = key; $('pN').textContent = hp; $('pM').textContent = '/ ' + Math.round(player.max); $('pHp').style.width = Math.min(100, hp / player.max * 100) + '%'; }
  if (near !== nearWas) $('duel').classList.toggle('near', nearWas = near); if (out !== outWas) $('duel').classList.toggle('out', outWas = out);   // out: down, or it is over. Nothing you could still use stays on the screen
}

/* ---------- the crosshair: how far it is open, and whether an enemy is under it ---------- */
let heat = 0, look = 0, over = false; const O = {open:0, over:false};
export const coolAim = () => { heat = 0; over = false; look = 0; };
export function aimHud(dt, kick){   // kick: 1 right after a shot
  heat = Math.max(heat * Math.exp(-7 * dt), kick > .6 ? 1 : 0); if (heat < .02) heat = 0; const st = player.st;
  const wide = clamp(Math.tan(st.spr || 0) * innerHeight / 2 / Math.tan(cam.fov * Math.PI / 360), 4, 30);   // where the shots of this gun really go, in pixels
  O.open = cfg.xr ? Math.round(heat * wide) : 0;
  if (!cfg.xe || !A || player.dead || duel.over){ O.over = over = false; return O; }
  if ((look -= dt) <= 0){ look = .04; const o = cam.getWorldPosition(V3()), hit = cast(o, cam.getWorldDirection(V3()), rivals(player).filter(f => !f.dead && !f.prop), player.thru).hits[0]; over = !!hit && hit.d <= (st.reach || 60); }
  O.over = over; return O;
}

/* ---------- what killed you ---------- */
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], who = f => !f ? '?' : f.seat != null ? 's' + f.seat : f.id != null ? 'e' + f.id : f;
let log = new Map(), last = null;
export const freshLife = () => { log = new Map(); last = null; }, lastFoe = () => last;
export function hitBy(from, dmg){   // the player lost dmg health. All pellets of one shot are one hit
  if (from) last = from; const k = who(from), g = log.get(k) || {n:0, dmg:0, at:-9}; if (T - g.at > .045) g.n++; g.at = T; g.dmg += dmg; log.set(k, g);
}
export function howYouDied(from, left, they = 'They'){   // "Three hits, 80 damage. They had 12 health left." left: the health of whoever did it, if we know
  const g = log.get(who(from)); if (!g) return left > 0 ? they + ' had ' + Math.ceil(left) + ' health left.' : ''; let rest = 0; for (const o of log.values()) if (o !== g) rest += o.dmg;
  return (WORDS[g.n] || g.n) + (g.n === 1 ? ' hit, ' : ' hits, ') + Math.max(1, Math.round(g.dmg)) + ' damage' + (rest >= 1 ? ', after others did ' + Math.round(rest) : '') + '.' + (left > 0 ? ' ' + they + ' had ' + Math.ceil(left) + ' health left.' : '');
}
export function aGun(st){   // with its article: an SMG, a shotgun, claws
  const n = st.gun === 'SMG' ? 'SMG' : st.gun.toLowerCase(); return /[^s]s$/.test(n) ? n : (/^([aeiou]|SMG)/.test(n) ? 'an ' : 'a ') + n;
}

/* ---------- the kill feed: who, with what, whom. feed.webp has one picture of 96 by 40 for each of ICONS, white on nothing (tests/feedpics.cjs draws it) ---------- */
export const ICONS = ['p', 'rev', 'blun', 'n', 'xbow', 'sawn', 'b', 'mark', 'r', 'rail', 'q', 'beam', 'k', 'hand', 'tp', 'tn', 'tb', 'tr', 'tq', 'tk', 'slam', 'cannon', 'claw', 'head', 'shove'];
export const iconOf = f => f.st.reach ? 'claw' : f.st.none ? 't' + f.t : f.st.id || f.t;
export function icon(id){ const i = document.createElement('i'), n = Math.max(0, ICONS.indexOf(id)); i.className = 'gi' + (id === 'head' ? ' head' : ''); i.style.setProperty('--i', n); return i; }

/* ---------- connections: bars next to a name, frame rate and ping ---------- */
const STEPS = [70, 140, 250];   // milliseconds there and back: up to the first is four bars
export const LOST = 5000;   // nothing heard for this long: no bars at all
export const ago = (was, ms) => was == null ? ms : was * .6 + ms * .4;
export const strength = ms => ms == null ? null : ms < 0 ? 0 : 4 - STEPS.filter(s => ms > s).length;
export function bars(ms){   // ms: there and back, -1 for gone quiet, null when there is nothing to show
  const n = strength(ms); if (n == null) return null; const s = document.createElement('span'); s.className = 'cb b' + n; s.title = ms < 0 ? 'Connection lost for now' : Math.round(ms) + ' ms'; s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Connection: ' + (ms < 0 ? 'lost' : ['', 'bad', 'weak', 'good', 'very good'][n])); for (let i = 0; i < 4; i++) s.append(document.createElement('i')); return s;
}
export const netMs = () => !net || !net.c || net.ms == null ? null : Date.now() - net.rx > LOST ? -1 : net.ms;
export function foeBars(){   // next to the name of your opponent, wherever it is written: every .foeBars on the page
  const ms = netMs(), n = strength(ms), key = n + '|' + (ms > 0 ? Math.round(ms / 10) : ms); for (const e of document.querySelectorAll('.foeBars')) if (e.dataset.k !== key){ e.dataset.k = key; const b = bars(ms); e.replaceChildren(...(b ? [b] : [])); }
}
let frames = 0, since = 0, slowest = 0;
export function countFrame(now, raw){   // once per picture. Twice a second the line in the corner says how it is going
  frames++; slowest = Math.max(slowest, raw); if (now - since < 500) return; const fps = Math.round(frames * 1000 / (now - since)); since = now; frames = 0; const box = $('perf'), on = cfg.perf && mode === 'duel'; if (box.hidden === on) box.hidden = !on; if (!on) return;
  const R = room(), ms = net ? netMs() : R && !R.host ? R.ms ?? null : null; box.textContent = fps + ' fps' + (ms == null ? '' : ', ' + (ms < 0 ? 'connection lost' : Math.round(ms) + ' ms'));
}
