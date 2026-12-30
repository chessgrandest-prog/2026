import { $, ABN, cfg, player, duel, lsRead, lsWrite, sfx } from './game.js';
import { key, cap, click, moveCaps } from './duel-card.js';
import { TOSS } from './arms.js';
/* Blunderground, boot camp: Practice with orders. Seven of them, about a minute, and somebody unpleasant who gives them.
   To add an order: a line in ORDERS. keys: what it shows, say: the sergeant, start: what has to be ready for it, done: true once they did it (c.n is theirs to count with).
   game.js calls campStart, campStep and campEnd. Your best time is kept in this browser. Nothing at the top level may use game.js. */
const KEY = 'chessfile.fpscamp', NAG = 9;   // NAG: seconds before the sergeant loses patience
export const campBest = () => { const t = lsRead(KEY, {}).t; return t > 0 ? Math.round(t) : 0; };
const ORDERS = [
  {name:'Walk around', keys:() => [key('Move', ...moveCaps())], say:'You have no legs. I don\u2019t care. Move.', done:(c, dt) => (c.n += Math.min(1, Math.hypot(player.pos.x - c.x, player.pos.z - c.z)), c.x = player.pos.x, c.z = player.pos.z, c.n > 8)},
  {name:'Jump', keys:() => [key('Jump', cap(cfg.keys.jump))], say:'Leave the ground. The ground will be relieved.', done:() => player.pos.y > .4},
  {name:'Hit a target three times', keys:() => [key('Fire', click())], say:'No gun, a family, and it can\u2019t shoot back. Even you can hit that.', start:c => { c.n = duel.hits; }, done:c => duel.hits >= c.n + 3},
  {name:'Reload', keys:() => [key('Reload', cap(cfg.keys.rl))], say:'Count your bullets. The ones who don\u2019t are in the graveyard. It is one of our arenas.', start(){ player.ammo = Math.min(player.ammo, Math.ceil(player.st.mag / 2)); player.rl = 0; }, done:() => player.rl > 0},
  {name:'Use your ability', keys:() => [key(ABN[player.st.ab], cap(cfg.keys.ab))], say:'Every piece has a trick. A knight\u2019s trick is leaving quickly.', start(){ player.abT = 0; }, done:() => player.abT > 0},
  {name:'Throw something', keys:() => [key(TOSS[player.t].name, cap(cfg.keys.toss))], say:'A horseshoe. They bring luck, just not to whoever is in front of you.', start(){ player.tossT = 0; }, done:() => player.tossT > 0},
  {name:'Finish one off', keys:() => [key('Fire', click()), key('Reload', cap(cfg.keys.rl))], say:'Aim for the head. It is the round part.', start:c => { c.n = duel.kills; }, done:c => duel.kills > c.n}
];
const NAGS = ['Any day now.', 'I have seen captured pawns move faster.', 'The key is right there on your screen. I drew it myself.', 'Take your time. The enemy loves that.'];
let C = null;
export function campStart(){ C = {i:-1, t:0, nag:0, at:0, n:0, x:player.pos.x, z:player.pos.z, over:false}; next(); }
export const camping = () => !!C && !!duel && !!duel.camp && !C.over;
function next(){
  C.i++; C.at = C.t; C.n = 0; if (C.i >= ORDERS.length) return; const o = ORDERS[C.i]; if (o.start) o.start(C); $('campT').textContent = o.name; $('campK').replaceChildren(...o.keys()); $('campS').textContent = '\u201c' + o.say + '\u201d';
  $('campN').textContent = 'Order ' + (C.i + 1) + ' of ' + ORDERS.length; if (C.i) sfx.move();
}
export function campStep(dt){   // true when the last order is done
  if (!camping()) return false; C.t += dt; if (ORDERS[C.i].done(C, dt)) next(); else if (C.t - C.at > NAG){ C.at = C.t; $('campS').textContent = '\u201c' + NAGS[C.nag++ % NAGS.length] + '\u201d'; }
  if (C.i < ORDERS.length) return false; C.over = true; $('duel').classList.remove('camp'); return true;
}
export function campEnd(){   // what the sergeant thinks of it
  const s = Math.max(1, Math.round(C.t)), was = campBest(), best = !was || s < was; if (best) lsWrite(KEY, {t:s}); const aim = duel.shots ? Math.round(100 * duel.hits / duel.shots) : 0;
  return s + ' seconds' + (best ? was ? ', your best yet' : '' : '. Your best is ' + was) + '. ' + aim + '% of your shots hit.\n\u201c' + (s < 30 ? 'Fast. Your opponents will hate you. I already do.' : s < 60 ? 'Under a minute. Don\u2019t let it go to your head. They aim for that.' : s < 100 ? 'You will do fine. As a distraction.' : 'I have trained rooks that were quicker, and they were still in the box.') + '\u201d';
}
