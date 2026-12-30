import { $, NAMES, GLYPH, ABN, STATS, ARMS, cfg, keyName } from './game.js';
import { TOSS } from './arms.js';
import { canSwap, canToss } from './swap.js'; import { named } from './badge.js';
/* Blunderground: what you see before a duel. The two pieces, the keys as little icons, and the bars that compare guns (also in every other place where you pick one).
   Nothing at the top level here may use game.js. */
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };

/* ---------- guns ----------
   damage: one shot with every pellet in it. speed: shots a second. range: how far away it is still worth shooting, from its spread and from near, far and low in arms.js. All from 0 to 1, between the worst and the best gun */
const RAW = [['Damage', s => s.dmg * s.pel], ['Speed', s => 1 / (s.rate + (s.charge ? s.spin : 0))], ['Range', s => Math.min(.55 / s.spr, s.far ? s.near + (s.far - s.near) * s.low : 45)]]; let ends = null;
export function gunBars(st){
  ends = ends || RAW.map(([, f]) => { const l = Object.values(ARMS).flat().map(s => Math.log(f(s))); return [Math.min(...l), Math.max(...l)]; });
  const box = el('span', null, 'gb'); RAW.forEach(([name, f], i) => { const v = Math.max(0, Math.min(1, (Math.log(f(st)) - ends[i][0]) / (ends[i][1] - ends[i][0]))), n = 1 + Math.round(v * 9), d = el('span', name), u = el('u'); u.style.setProperty('--v', n * 10 + '%'); u.setAttribute('role', 'img'); u.setAttribute('aria-label', n + ' of 10'); d.append(u); box.append(d); }); return box;
}

/* ---------- keys ---------- */
const MOUSE = {aim:'<path d="M12 1v3M12 24v3M1 14h3M20 14h3"/>', left:'<path d="M7 12V9a5 5 0 0 1 5-5v8z" fill="currentColor"/>', right:'<path d="M17 12V9a5 5 0 0 0-5-5v8z" fill="currentColor"/>'};
function mouse(part, say){ const s = el('span', null, 'kM'); s.innerHTML = '<svg viewBox="0 0 24 28" width="21" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="7" y="4" width="10" height="19" rx="5"/>' + MOUSE[part] + '</svg>'; s.setAttribute('role', 'img'); s.setAttribute('aria-label', say); return s; }
export const cap = code => el('kbd', typeof code === 'number' ? code : code === 'Escape' ? 'Esc' : keyName(code)), click = () => mouse('left', 'Left click');
export function key(name, ...caps){ const s = el('span', null, 'key'); s.append(...caps, el('em', name)); return s; }
export const moveCaps = () => [cfg.keys.f, cfg.keys.l, cfg.keys.b, cfg.keys.r].map(cap);
export function drawKeys(box, f){   // everything this piece can do right now. Without one: the keys in general
  const k = cfg.keys; if (!f) return box.replaceChildren(key('Move', ...moveCaps()), key('Aim', mouse('aim', 'Mouse')), key('Fire', click()), key('Ability', cap(k.ab)), key('Jump', cap(k.jump)), key('Reload', cap(k.rl)), key('Change guns', cap(1), cap(2), cap(3)), key('Throw', cap(k.toss)), key('Crouch, slide', cap(k.duck)), key('Shove', cap(k.shove)), key('Taunt', cap(k.taunt)), key('Pause', cap('Escape')));
  const st = f.st, l = [key('Move', ...moveCaps()), key('Aim', mouse('aim', 'Mouse'))];
  if (!st.none) l.push(key('Fire', click())); l.push(key(ABN[st.ab], cap(k.ab)), key('Jump', cap(k.jump))); if (!st.none) l.push(key('Reload', cap(k.rl)));
  if (st.scope) l.push(key('Scope', cfg.rclick === 'scope' ? mouse('right', 'Right click') : cap(k.scope))); if (canSwap(f)) l.push(key('Guns', ...ARMS[f.t].map((_, g) => cap(g + 1)))); if (canToss(f)) l.push(key(TOSS[f.t].name, cap(k.toss)));
  if (!st.reach) l.push(key('Crouch', cap(k.duck)), key('Shove', cap(k.shove)));
  box.replaceChildren(...l);
}

/* ---------- the card ---------- */
function side(t, who, cls){ const d = el('div', null, cls), s = el('span'); s.append(cls === 'me' ? el('small', who) : named(el('small', who), who), el('b', NAMES[t]), el('small', STATS[t].hp + ' health, ' + ABN[STATS[t].ab].toLowerCase())); d.append(el('i', GLYPH[t] + '\uFE0E'), s); return d; }
export function duelCard(me, him, foe){   // me: the player, him: the other one, foe: their name
  const D = $('ovD'); D.replaceChildren(side(me.t, 'You', 'me'), el('strong', 'vs'), side(him.t, foe, 'him')); D.hidden = $('ovK').hidden = false; $('ov').classList.add('versus'); drawKeys($('ovK'), me);
}
