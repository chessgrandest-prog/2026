import { $, GLYPH, NAMES, player } from './game.js';
import { ORDER } from './arms.js';
/* Blunderground, Promotion: everybody starts as a pawn, and kills make you the next piece, with its gun. Enough of them as a king wins.
   ffa.js runs the match. In here: how far somebody is, counted in steps (s.q, which everybody already hears about). each: how many kills one promotion takes.
   A shove off the board throws you back a whole piece, and whoever takes down the leader climbs two steps instead of one. The last piece can't be skipped:
   to win you have to get somebody as a king. Nothing at the top level here may use game.js. */
export const top = each => ORDER.length * each, rank = (q, each) => Math.min(ORDER.length - 1, Math.floor(q / each)), pieceOf = (q, each) => ORDER[rank(q, each)];
export const climb = (q, worth, each) => { const king = (ORDER.length - 1) * each; return Math.min(top(each), q < king ? Math.min(king, q + worth) : q + 1); };
export const fall = (q, each) => Math.max(0, q - each);
let was = '';
export function ladder(q, each, col){   // the six pieces at the top of the screen, and where you are
  const box = $('flags'), k = q + '|' + each + '|' + col; if (k === was && box.children.length) return; was = k; const now = rank(q, each); box.textContent = '';
  [...ORDER].forEach((t, i) => { const b = document.createElement('b'); b.textContent = GLYPH[t] + '\uFE0E'; b.className = 'rung' + (i === now ? ' here' : '') + (i < now ? ' on' : ''); b.style.setProperty('--k', i <= now ? col : '#c9ced6'); b.style.setProperty('--h', (i < now ? 100 : i > now ? 0 : Math.round((q - now * each) / each * 100)) + '%'); box.append(b); });
  box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'You are a ' + NAMES[ORDER[now]].toLowerCase() + ', step ' + (now + 1) + ' of 6');
}
export const ladderOff = () => { was = ''; const b = $('flags'); b.removeAttribute('role'); b.removeAttribute('aria-label'); };
export const nowA = t => 'You are a ' + NAMES[t].toLowerCase() + ' now', withGun = (f, each) => (f.st.gun === 'SMG' ? 'SMG' : f.st.gun) + (player === f && f.t === 'k' ? '. ' + ['', 'One more', 'Two more', 'Three more'][each] + ', and you win.' : '.');
