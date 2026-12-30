import { $, GLYPH, showOv, mode, keyName, sfx } from './game.js';
import { chatting } from './chat.js'; import { named } from './badge.js';
/* Blunderground, the results screen: who did what, medals, and a vote for the next map. Any mode can use it.

   showResults({title, text, button:[text, function], alt:{text, fn}, groups, cols, medals, vote})
     groups   [{name, col, score, rows}]: one per team, or a single one without a name
     rows     [{i, name, t: piece, col, me, off: faded, v: one text per column}]
     cols     the words above the numbers
     medals   what medalsOf() gave
     top      nothing, or something to put above the table. small: then the medals only stand next to the names
     vote     nothing, or what newVote() gave, with pick(n) for a click

   Numbers of one player (blank(), packed by pack()): h headshots, s shots, l shots that hit, t longest life, b best streak, g damage, v shoved off the board, x killed with something thrown, c crowns taken, w health lost by shooting real furniture.
   The same circle as the other files: nothing at the top level may use game.js. */
const ORDER = 'hsltbgvxcw', LIM = {h:999, s:99999, l:99999, t:9999, b:999, g:1e6, v:999, x:999, c:999, w:9999};
export const blank = () => ({h:0, s:0, l:0, t:0, b:0, g:0, v:0, x:0, c:0, w:0});
export const pack = z => [...ORDER].map(k => Math.round((z && z[k]) || 0));
export const unpack = a => { const z = blank(); if (Array.isArray(a)) [...ORDER].forEach((k, i) => { const v = +a[i]; z[k] = isFinite(v) ? Math.max(0, Math.min(LIM[k], v)) : 0; }); z.l = Math.min(z.l, z.s); return z; };
export const aim = z => z.s ? Math.round(100 * z.l / z.s) : -1;
export const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const n = (v, w) => v + ' ' + w + (v === 1 ? '' : 's');

/* ---------- medals ---------- */
const PIC = {
  heads:'<circle cx="12" cy="9" r="4.5"/><path d="M12 1.5v4M12 12.5v4M4.5 9h4M15.5 9h4M7 21c1-3 9-3 10 0"/>', life:'<circle cx="12" cy="13" r="7.5"/><path d="M12 8.500V13l3 2M9.5 2.500h5M12 2.500v3"/>',
  blind:'<circle cx="11" cy="12" r="6"/><path d="M11 3v4M11 17v4M2 12h4M16 12h4M19.5 3.500l-15 17"/>', aim:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  dmg:'<path d="M12 2l2.3 5.700L20 5l-2.3 5.500L22 13l-5.5 1.500L18 20l-5-3-3 5-1-5.5-6 1.5 3.5-4.500L2 10l6-.5L6.5 4l4 3.500z"/>', streak:'<path d="M12 2.500c1 4 6 6 6 11.500a6 6 0 0 1-12 0c0-2.5 1.5-4 2.5-5 .3 2 1 3 2 3.5-.5-4 .3-7.5 1.5-10z"/>',
  grave:'<path d="M6 21V10a6 6 0 0 1 12 0v11M3.5 21h17M12 8.500v6M9.5 10.500h5"/>', palm:'<path d="M7.5 21c-2-3-4-5.5-4-7s2-1 3.5 1V6a1.3 1.3 0 0 1 2.6 0v5-7a1.3 1.3 0 0 1 2.6 0v7-6a1.3 1.3 0 0 1 2.6 0v6-4a1.3 1.3 0 0 1 2.6 0V15c0 3-1 4.5-2 6z"/>',
  bomb:'<circle cx="10.5" cy="14.5" r="6.5"/><path d="M15 9.500l2-2M17 7.500c0-3 3-2 3-4.5"/>', crown:'<path d="M3.5 18.500L2.5 7.500l5 4L12 4l4.5 7.5 5-4-1 11z"/>', flag:'<path d="M5.5 21.500v-19M5.5 3.500c5-2.5 8 2.5 13 0v9c-5 2.5-8-2.5-13 0"/>', chair:'<path d="M7 3v18M7 12h10v9M7 3c3 0 4 1 4 4v5M7 16.500h10"/>', dove:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 12l-6.3 6.300M12 12l6.3 6.3"/>'
};
// v: the number that counts, or null when this player can't have it. w: under the name. low: the smallest number wins
const MEDALS = {
  chair:{n:'Furniture critic', about:'Lost the most health by shooting real furniture', v:r => r.z.w >= 15 ? r.z.w : null, w:v => 'Lost ' + Math.round(v) + ' health to a chair'},
  heads:{n:'Head hunter', about:'Most headshots', v:r => r.z.h || null, w:v => n(v, 'headshot')},
  life:{n:'Will to live', about:'Longest life', v:r => r.z.t >= 5 ? r.z.t : null, w:v => clock(v) + ' in one life'},
  blind:{n:'Worst aim', about:'Fewest shots that hit', low:true, v:r => r.z.s >= 12 && !r.claws ? aim(r.z) : null, w:(v, r) => v ? v + '% hit. Those poor walls' : 'Not one of ' + r.z.s + ' shots hit'},
  aim:{n:'Sharp eye', about:'Best aim', v:r => r.z.s >= 12 && !r.claws && aim(r.z) >= 25 ? aim(r.z) : null, w:v => v + '% of shots hit'},
  crown:{n:'Regicide', about:'Took down the leader', v:r => r.z.c || null, w:v => n(v, 'crown') + ' knocked off'},
  flag:{n:'Flag bearer', about:'Most flags raised', v:r => r.q || null, w:v => n(v, 'flag') + ' raised'},
  streak:{n:'On a roll', about:'Most kills in one life', v:r => r.z.b >= 3 ? r.z.b : null, w:v => v + ' without dying'},
  palm:{n:'Touch move', about:'Most shoved off the board', v:r => r.z.v || null, w:v => v + ' shoved'},
  bomb:{n:'Special delivery', about:'Most kills with something thrown', v:r => r.z.x >= 2 ? r.z.x : null, w:v => v + ' by airmail'},
  grave:{n:'Regular customer', about:'Most deaths', v:r => r.d >= 3 ? r.d : null, w:v => n(v, 'visit') + ' to the graveyard'},
  dmg:{n:'Property damage', about:'Most damage', v:r => r.z.g >= 100 ? r.z.g : null, w:v => Math.round(v) + ' damage'},
  dove:{n:'Pacifist', about:'Never hurt a soul', v:r => !r.k && !r.z.g && r.z.t > 0 ? 1 : null, w:() => 'Never hurt a soul'}
};
const ALWAYS = ['heads', 'life', 'blind'];
export function medalsOf(rows, most = 6){   // rows: [{i, k, d, q, z, claws}]. The three everybody asks for, and then whatever goes to somebody who has none yet
  const got = [], has = {}; if (rows.length < 2) return got;
  const give = (id, fresh) => {
    const M = MEDALS[id], l = rows.map(r => [M.v(r), r]).filter(x => x[0] !== null); if (!l.length || (M.low && l.length < 2)) return false; const top = (M.low ? Math.min : Math.max)(...l.map(x => x[0])), won = l.filter(x => x[0] === top); if (won.length > 1 && won.length === rows.length) return false;   // when everybody has it, nobody does
    const [v, r] = won.sort((a, b) => (has[a[1].i] || 0) - (has[b[1].i] || 0))[0]; if (fresh && has[r.i]) return false; has[r.i] = (has[r.i] || 0) + 1; got.push({id, i:r.i, name:M.n, about:M.about, text:M.w(v, r)}); return true;
  };
  for (const id of ALWAYS) give(id); const rest = Object.keys(MEDALS).filter(id => !ALWAYS.includes(id)); for (const id of rest) if (got.length < most) give(id, true); for (const id of rest) if (got.length < Math.min(most, 4) && !got.some(m => m.id === id)) give(id); return got;
}
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
function pic(id){ const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = PIC[id]; return s; }   // only ever one of the drawings above

/* ---------- the vote ---------- */
export const newVote = (maps, names, pick) => ({maps, names, pick, by:{}});   // by: {seat: which one}
export const counts = v => v.maps.map((_, k) => Object.values(v.by).filter(x => x === k).length);
export function winner(v){ const c = counts(v), top = Math.max(...c), l = v.maps.filter((_, k) => c[k] === top); return l[Math.floor(Math.random() * l.length)]; }   // a tie is up to chance, and so is a vote nobody bothers with
let now = null;   // what is on the screen
export function paintVote(){
  if (!now || !now.vote || $('ovTb').hidden) return; const v = now.vote, c = counts(v), all = Object.keys(v.by).length;
  $('ovTb').querySelectorAll('.vote button').forEach((b, k) => { const mine = v.by[now.me] === k; b.setAttribute('aria-checked', mine); b.lastChild.textContent = !all ? '' : c[k] ? n(c[k], 'vote') : 'No votes'; b.classList.toggle('top', c[k] > 0 && c[k] === Math.max(...c)); });
}
function voteBox(v, alone){
  const box = el('div', null, 'vote'), row = el('div'); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'The next map'); box.append(el('h3', alone ? 'Next map' : 'Vote for the next map'), row);
  v.maps.forEach((m, k) => { const b = el('button'), im = el('img'), t = el('span'); b.type = 'button'; b.setAttribute('role', 'radio'); im.src = 'fps/maps/' + m + '.webp'; im.alt = ''; im.width = 240; im.height = 135; im.onerror = () => im.remove(); t.append(el('kbd', k + 1), ' ' + v.names[k]); b.append(im, t, el('small')); b.onclick = () => v.pick(k); row.append(b); }); return box;
}
addEventListener('keydown', e => { const k = /^(?:Digit|Numpad)([1-3])$/.exec(e.code); if (!k || e.repeat || e.ctrlKey || e.altKey || e.metaKey || !now || !now.vote || mode !== 'result' || $('ov').hidden || $('ovTb').hidden || !$('set').hidden || chatting() || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; if (now.vote.maps[k[1] - 1]){ e.preventDefault(); now.vote.pick(k[1] - 1); } });

/* ---------- the table ---------- */
export function showResults(o){   // me: my own seat, alone: no other people here
  showOv(o.title, o.text, o.button[0], o.button[1], o.alt); now = o; const box = $('ovTb'), t = el('table'), has = i => o.medals.filter(m => m.i === i); box.textContent = ''; $('ov').classList.add('wide');
  const head = el('tr'); head.append(el('th', '#'), el('th', 'Player', 'who'), ...o.cols.map(c => { const h = el('th', c); h.scope = 'col'; return h; })); const th = el('thead'); th.append(head); t.append(th); let at = 0;
  for (const g of o.groups){
    const b = el('tbody'); if (g.name){ const r = el('tr', null, 'team'), h = el('th', g.name); r.style.setProperty('--k', g.col); h.colSpan = 2; h.scope = 'rowgroup'; const s = el('td', g.score); s.colSpan = o.cols.length; r.append(h, s); b.append(r); }
    for (const p of g.rows){
      const r = el('tr', null, (p.me ? 'me' : '') + (p.off ? ' off' : '')), w = el('td', null, 'who'), i = el('i', GLYPH[p.t] + '\uFE0E'), nm = named(el('b', p.name), p.bot ? '' : p.name); i.setAttribute('aria-hidden', 'true'); i.style.color = nm.style.color = p.col; w.append(i, nm); if (p.me) w.append(el('small', ' you'));
      for (const m of has(p.i)){ const q = el('span', null, 'md ' + m.id); q.title = m.name + ': ' + m.text; q.append(pic(m.id), el('span', m.name, 'vh')); w.append(q); }
      r.append(el('td', ++at), w, ...p.v.map(x => el('td', x))); b.append(r);
    } t.append(b);
  }
  if (o.top) box.append(o.top); box.append(t);
  if (o.medals.length && !o.small){ const l = el('ul', null, 'mds'), who = i => o.groups.flatMap(g => g.rows).find(r => r.i === i); o.medals.forEach((m, k) => { const p = who(m.i); if (!p) return; const li = el('li', null, p.me ? 'me' : ''), d = el('div'), b = el('b', p.name); li.title = m.about; li.style.setProperty('--d', k * .09 + 's'); b.style.color = p.col; const c = el('span', null, 'md big ' + m.id); c.append(pic(m.id)); d.append(el('strong', m.name), b, el('small', m.text)); li.append(c, d); l.append(li); }); box.append(l); if (!o.again && o.medals.some(m => (who(m.i) || {}).me)) sfx.fanfare(2); }
  if (o.vote) box.append(voteBox(o.vote, o.alone)); box.hidden = false; paintVote();
}
