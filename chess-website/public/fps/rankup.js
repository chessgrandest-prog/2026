import { $, sfx, cfg, calm, announcer } from './game.js'; import { shield, RANK_NAMES, COLORS, rankNo } from './badge.js';
/* Blunderground: a new rank. The old badge gets hammered to pieces, the new one comes down on top of it, and everybody in the house hears it.
   rankUp({was, now: names of ranks, from, to: ratings, got: what it opens in the Locker, then}). was is empty for the very first one.
   About three seconds, a click or a key goes on. With reduced motion, or with effects switched off, it is all there at once. The same circle as the other files. */
const SAY = {   // what the house thinks of it
  'Pawn Shop':['Everybody starts somewhere. You start in a shop window, between a trumpet and somebody\u2019s wedding ring.'],
  'Loose Cannon':['You hit things now. Sometimes even the ones you aim at.', 'Dangerous, mostly to the furniture.'],
  'Hitman':['People would pay for this. Do not tell them how close it was.', 'It is nothing personal. It never is, at these prices.'],
  'Grim Reaper':['Somewhere, a pawn just updated its will.', 'They used to hear you coming. Now they only hear you.'],
  'Grandmurderer':['There is nothing above this. Only you, a crown, and a great many letters of complaint.']
};
const DOWN = {
  'Pawn Shop':'Welcome back to the pawn shop. They kept your spot in the window.', 'Loose Cannon':'No longer a Hitman. The agency would like its suit back.',
  'Hitman':'The scythe has been returned. There was a scratch on it.', 'Grim Reaper':'Off the throne. The crown goes to somebody with a pulse.'
};
export const fell = (was, now) => rankNo(was) > rankNo(now) && rankNo(now) ? DOWN[now] : '';
export const rose = (was, now) => rankNo(now) > rankNo(was);
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
let live = null; export const rankingUp = () => !!live;
export function rankUp(o){
  if (live) live(); const n = rankNo(o.now), w = rankNo(o.was), D = $('rkUp'), still = calm.matches || cfg.motion === 'off', q = SAY[o.now] || [''], T0 = still ? 0 : w ? 900 : 500, timers = [], at = (ms, f) => timers.push(setTimeout(f, still ? 0 : ms)); if (!n) return void (o.then && o.then());
  D.textContent = ''; D.className = 'r' + n + (still ? ' still' : ''); D.style.setProperty('--b', COLORS[n]); D.hidden = false; const rays = el('div', null, 'rays'), sky = document.createElement('canvas'), hold = el('div', null, 'hold'), text = el('div', null, 'words'), h = el('h2', o.now), num = el('b', String(still ? o.to : o.from), 'num'), go = el('button', 'Continue', 'go');
  h.id = 'rkUpT'; go.type = 'button'; if (w) hold.append(Object.assign(el('div', null, 'old'), {})); if (w){ for (const k of ['l', 'r']){ const half = el('div', null, k); half.append(shield(w)); hold.lastChild.append(half); } } const fresh = el('div', null, 'new'); fresh.append(shield(n)); hold.append(fresh, el('i', null, 'ring'));
  const line = el('p', null, 'num'); line.append('Rating ', num); text.append(el('small', w ? 'New rank' : 'Your first rank'), h, el('p', q[Math.floor(Math.random() * q.length)]), line); if (o.got && o.got.length){ const g = el('p', 'New in the Locker: ' + o.got.join(', '), 'got'); text.append(g); } text.append(go); D.append(rays, sky, hold, text); D.setAttribute('aria-labelledby', h.id);
  const stop = spray(sky, still ? 0 : 60 + n * 45, T0, COLORS[n]);
  at(w ? 260 : 0, () => { if (w){ D.classList.add('crack'); sfx.raw.puff(.05, .3, 2400, 'highpass'); sfx.raw.tone(190, .16, 'triangle', .3, 70); } });
  at(T0 - 420, () => { for (let i = 0; i < 6; i++) sfx.raw.puff(.16, .05 + i * .02, 400 + i * 500, 'bandpass', i * .06, 0, 1.2); });
  at(T0, () => { D.classList.add('land'); const v = .5 + n * .1; sfx.raw.puff(.09, .55 * v, 1400, 'highpass'); sfx.raw.puff(.7, .7 * v, 480); sfx.raw.tone(82, .9, 'sine', .8 * v, 24); for (const [f, d] of [[1900, 1.2], [2870, .8], [4310, .5]]) sfx.raw.tone(f, d, 'sine', .05 * v, f * .98); });
  at(T0 + 520, () => { D.classList.add('tell'); chord(n); announcer.speak(o.now, {soon:true}); });
  if (!still) at(T0 + 700, () => { const t0 = performance.now(), tick = () => { if (!live) return; const k = Math.min(1, (performance.now() - t0) / 900), v = Math.round(o.from + (o.to - o.from) * (1 - (1 - k) ** 3)); if (num.textContent !== String(v)){ num.textContent = v; sfx.raw.tone(700 + 500 * k, .03, 'square', .02); } if (k < 1) requestAnimationFrame(tick); }; tick(); });
  if (still) D.classList.add('crack', 'land', 'tell'); go.focus({preventScroll:true});
  const early = performance.now(), end = () => { if (live !== end) return; live = null; timers.forEach(clearTimeout); stop(); removeEventListener('keydown', key, true); D.hidden = true; D.textContent = ''; if (o.then) o.then(); };
  const skip = () => { if (performance.now() - early < (still ? 0 : T0 + 500)) return; end(); }, key = e => { if (e.key === 'Tab'){ e.preventDefault(); return; } if (['Enter', ' ', 'Escape'].includes(e.key)){ e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) skip(); } };   // nobody clicks it away by accident before it has landed
  live = end; go.onclick = e => { e.stopPropagation(); skip(); }; D.onclick = skip; addEventListener('keydown', key, true);
}
function chord(n){ const l = [196, 247, 294, 392, 494, 587, 784].slice(0, 2 + n); l.forEach((f, i) => { sfx.raw.tone(f, .9 + n * .15, 'triangle', .1, f, i * .07); sfx.raw.tone(f / 2, .9, 'sawtooth', .02, f / 2, i * .07); }); }
function spray(c, many, wait, col){   // sparks from under the badge
  if (!many) return () => {}; const x = c.getContext('2d'), l = []; let on = true, t0 = performance.now(), was = t0, lit = false; const size = () => { c.width = innerWidth; c.height = innerHeight; }; size(); addEventListener('resize', size);
  const step = now => { if (!on) return; const dt = Math.min(.05, (now - was) / 1000); was = now; if (!lit && now - t0 >= wait){ lit = true; const cx = c.width / 2, cy = c.height * .34; for (let i = 0; i < many; i++){ const a = Math.random() * 6.283, v = 180 + Math.random() * 760; l.push({x:cx, y:cy, vx:Math.cos(a) * v, vy:Math.sin(a) * v * .8 - 160, t:.7 + Math.random() * 1.5, s:1.5 + Math.random() * 2.8, c:Math.random() < .35 ? '#fff' : Math.random() < .5 ? '#ffd76a' : col}); } }
    x.clearRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; for (const p of l){ if (p.t <= 0) continue; p.t -= dt; p.vx *= 1 - 1.4 * dt; p.vy += 620 * dt - p.vy * 1.1 * dt; p.x += p.vx * dt; p.y += p.vy * dt; x.globalAlpha = Math.min(1, Math.max(0, p.t) * 1.6); x.strokeStyle = p.c; x.lineWidth = p.s; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * .025, p.y - p.vy * .025); x.stroke(); }
    if (!lit || l.some(p => p.t > 0)) requestAnimationFrame(step); else x.clearRect(0, 0, c.width, c.height); }; requestAnimationFrame(step); return () => { on = false; removeEventListener('resize', size); };
}
