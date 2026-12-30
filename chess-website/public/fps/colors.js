import { cfg } from './game.js';
/* Blunderground: the colors that tell people apart, all in one place so somebody who can't tell red from green can change them.
   Settings, Fight screen picks one of PALS, or "Pick my own" with cfg.ca, cb and ce. Only your own screen changes.
   a, b: the two teams     e: enemies (seen through walls, their health, the crosshair over them)     many: one for everybody in a free-for-all, first the players who came first
   The three ready-made ones that aren't the usual keep to colors that stay apart with red-green or blue-yellow color blindness, and differ in brightness too.
   Nothing at the top level here may use game.js. */
export const PALS = {
  usual:{name:'Usual', a:'#5aa9e6', b:'#e8604f', e:'#ff4b3a', many:['#5aa9e6', '#e8604f', '#68c46a', '#e6b13c', '#b184ec', '#4fd0c4', '#f08bc4', '#e9e3d2']},
  rg:{name:'Red-green', a:'#56b4e9', b:'#f0a000', e:'#ffd21f', many:['#56b4e9', '#f0a000', '#f5ec5a', '#0f7fd0', '#e08bbd', '#9a5a1c', '#f4f1ea', '#4a5260']},
  by:{name:'Blue-yellow', a:'#35c4c9', b:'#ff5a5f', e:'#ff3f5e', many:['#35c4c9', '#ff5a5f', '#f4f1ea', '#8d2f3f', '#1c7f86', '#ffb3b0', '#4a5260', '#a8e6e4']},
  own:{name:'Pick my own'}
};
const pal = () => { const p = PALS[cfg.pal] || PALS.usual; return cfg.pal === 'own' ? {...PALS.usual, a:cfg.ca, b:cfg.cb, e:cfg.ce} : p; };
export const foeCol = () => pal().e, manyCols = () => pal().many, plainCols = () => cfg.pal === 'usual';
export function colorName(h){   // what people would call it, because the teams are named after their colors
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
  if (d < .12) return l > .75 ? 'White' : l < .2 ? 'Black' : 'Gray'; const a = ((hi === r ? (g - b) / d : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
  return a < 16 ? 'Red' : a < 45 ? 'Orange' : a < 70 ? 'Yellow' : a < 160 ? 'Green' : a < 194 ? 'Teal' : a < 250 ? 'Blue' : a < 290 ? 'Purple' : a < 342 ? 'Pink' : 'Red';
}
const teamName = i => { const p = pal(), n = [colorName(p.a), colorName(p.b)]; return n[0] === n[1] ? ['First', 'Second'][i] : n[i]; };
export const TEAMS = [{get name(){ return teamName(0); }, get col(){ return pal().a; }}, {get name(){ return teamName(1); }, get col(){ return pal().b; }}];
export const zomCol = () => plainCols() ? '#8fc25a' : pal().b, aliveCol = () => plainCols() ? '#6fb7f0' : pal().a;
export const loud = (c, on) => { const f = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = f(c), b = f(on); return a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) < 110 ? '#ffe94d' : c; };   // c, or yellow where c would look the same as on
