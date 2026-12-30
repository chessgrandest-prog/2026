import { myName, lsRead, lsWrite, cfg, api } from './game.js';
import { room, rows, draw } from './ffa.js';
/* Blunderground: rank badges. A shield with a picture for each rank, next to a name in lobbies, chat, the kill feed and the scores.

   Nobody can say "I am a Grim Reaper" here. What people tell each other is a code from the server (accounts/seasons.js), and whoever gets one asks the server
   whose it is. The badge only shows when that account has the name it came with. Without an answer there is simply no badge.
   Messages: r in 'pk' and 'lk' to the host of a group match and in every seat it sends around, and in 'who', 'go' and 'ready' of a duel. Older pages ignore it.
   Showing your own is a switch in Settings (cfg.badge). The same circle as the other files: nothing at the top level may use game.js. */
export const RANK_NAMES = ['', 'Pawn Shop', 'Loose Cannon', 'Hitman', 'Grim Reaper', 'Grandmurderer'], COLORS = ['', '#b07840', '#8296ab', '#3f7fe0', '#8450d8', '#d9303c'];   // from the lowest up. The server sends the names as well
export const rankNo = name => Math.max(0, RANK_NAMES.indexOf(name));
const CODE = /^[A-Za-z0-9]{16}$/, SVG = 'http://www.w3.org/2000/svg', MINE = 'chessfile.fpsmyrank', OLD = 5 * 36e5, AGAIN = 3e5;
/* white on the color of the rank. d is dark, on top of the white */
const PIC = ['',
  '<path d="M5.5 6.2h13" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><path d="M12 6.5v1M7.8 6.5v5.5M16.2 6.5v5.5" stroke="#fff" stroke-width="1.1"/><circle cx="12" cy="9.7" r="2.5"/><circle cx="7.8" cy="14" r="2.5"/><circle cx="16.2" cy="14" r="2.5"/>',
  '<path d="M5.2 12.2l10.3-6.3 2.7 4.3-10.3 6.3a2.6 2.6 0 0 1-2.7-4.3z"/><circle cx="17.9" cy="5.3" r="1.15"/><circle cx="9.4" cy="16.2" r="3.2" class="d"/><circle cx="9.4" cy="16.2" r="2.3"/><circle cx="9.4" cy="16.2" r=".8" class="d"/>',
  '<circle cx="12" cy="11.6" r="4.7" fill="none" stroke="#fff" stroke-width="1.7"/><path d="M12 4.3v5M12 13.9v5M4.7 11.6h5M14.3 11.6h5" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>',
  '<path d="M8.3 19.3L15.6 5.2" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/><path d="M16.9 6.3C12.4 3 6.6 4.6 4.6 10.6c3-3 6.6-3.7 10.6-1.6z"/><path d="M10.3 12.3l3.2 1.6" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>',
  '<path d="M7.3 8.4L6.6 3.7l3 1.9L12 2.9l2.4 2.7 3-1.9-.7 4.7z" fill="#ffd76a"/><path d="M12 8.9c3.3 0 5.2 2 5.2 4.7 0 1.7-.8 2.7-1.9 3.3v2.3H8.7v-2.3c-1.1-.6-1.9-1.6-1.9-3.3 0-2.7 1.9-4.7 5.2-4.7z"/><circle cx="9.9" cy="13.5" r="1.35" class="d"/><circle cx="14.1" cy="13.5" r="1.35" class="d"/><path d="M10.9 17.2v2M13.1 17.2v2" class="l"/>'];
export function shield(r, won){   // the picture of rank r, 1 to 5. won: seasons won, for the gold edge
  const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'rb' + (won ? ' won' : '')); s.style.setProperty('--b', COLORS[r]); s.setAttribute('role', 'img'); s.setAttribute('aria-label', RANK_NAMES[r] + (won ? ', has won a season' : ''));
  s.innerHTML = '<title>' + RANK_NAMES[r] + (won ? ', has won a season' : '') + '</title><path class="s" d="M12 .9l9.7 2.9v8.3c0 5.6-3.9 9.3-9.7 11.1C6.2 21.4 2.3 17.7 2.3 12.1V3.8z"/><g fill="#fff">' + PIC[r] + '</g>'; return s;   // only our own text goes in here
}

/* ---------- whose code is it ---------- */
const known = new Map(), names = new Map(); let ask = new Set(), timer = 0;   // known: code to what the server said. names: a name to the code that came with it
export const codeOk = c => typeof c === 'string' && CODE.test(c) ? c : '';
export function claim(name, code){   // somebody called name sent this code
  const k = String(name || '').toLowerCase(); if (!k) return; code = codeOk(code); if (!code) return void names.delete(k); names.set(k, code); if (names.size > 60) names.delete(names.keys().next().value);
  const was = known.get(code); if (was && Date.now() - was.at < AGAIN) return; ask.add(code); timer = timer || setTimeout(look, 120);
}
async function look(){
  const l = [...ask].slice(0, 10); ask = new Set([...ask].slice(10)); timer = ask.size ? setTimeout(look, 400) : 0; let r; try { r = await api('/api/fps/badges?c=' + l.join(',')); } catch (e){ return; }
  if (!r || typeof r !== 'object') return; for (const c of l){ const x = r[c]; known.set(c, {at:Date.now(), name:x ? String(x.name || '').toLowerCase() : '', r:x && x.r >= 1 && x.r <= 5 ? x.r | 0 : 0, won:x ? x.won | 0 : 0}); } while (known.size > 100) known.delete(known.keys().next().value);
  const m = room(); if (m){ if (m.on) rows(); else draw(); } for (const f of also) f();
}
const also = []; export const onBadge = f => also.push(f);
export function badge(name){   // what stands behind a name, or null
  const k = String(name || '').toLowerCase(); if (!k) return null; if (k === myName().toLowerCase()){ const m = mine(); return m && cfg.badge ? shield(m.r, m.won) : null; }
  const b = known.get(names.get(k)); return b && b.r && b.name === k ? shield(b.r, b.won) : null;
}
export function named(e, name){ const b = badge(name); if (b) e.prepend(b, ' '); return e; }   // in front, because long names get cut off at the end

/* ---------- your own ---------- */
const saved = () => { const o = lsRead(MINE, {}); return o && o.u && o.u === myName().toLowerCase() ? o : null; };
function mine(){ const o = saved(), r = o && rankNo(o.rank); return r ? {r, won:(o.won | 0) > 0} : null; }
export const myCode = () => { const o = cfg.badge && saved(); return o && rankNo(o.rank) && Date.now() - (o.at || 0) < 2 * OLD ? codeOk(o.code) : ''; };   // what goes out to the others
export const stale = () => { const o = saved(); return !!myName() && (!o || Date.now() - (o.at || 0) > OLD); };   // time to ask for a new one
export function keepMine(r){ lsWrite(MINE, {u:myName().toLowerCase(), rank:r.rank, rating:r.rating, n:r.n, left:r.placed - r.n, code:codeOk(r.code), won:r.earned ? r.earned.won : 0, at:Date.now()}); }
