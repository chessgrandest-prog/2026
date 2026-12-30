import { STATS, ARMS, ORDER, TOSS } from './arms.js';
/* FPS Chess: which weapons are allowed. Whoever sets up a duel or a match chooses, and it goes for everybody in it.
   A choice (settings, menus) is one of: all, guns, toss, one:any, one:<piece><gun number>, rnd
   A rule (duel.w, and what the others are told) is what that came down to: all, guns, toss or one:<piece><gun number>
   and own, for an opponent whose version knows none of this: your one gun and nothing else.
   Everybody keeps the health, the speed and the ability of their piece, whatever they hold. */
export const LABEL = {all:'Everything', guns:'Guns only', toss:'Throwables only', rnd:'Random'}, SAME = 'Same gun for everybody';
const code = v => typeof v === 'string' && v.length === 6 && v.startsWith('one:') && ORDER.includes(v[4]) && !!ARMS[v[4]][v[5]] && /\d/.test(v[5]), gunIn = v => ARMS[v[4]][+v[5]];
const GUNS = [...ORDER].flatMap(t => ARMS[t].map((_, g) => 'one:' + t + g)), any = l => l[Math.floor(Math.random() * l.length)];
export const choiceOk = v => Object.hasOwn(LABEL, v) || v === 'one:any' || code(v) ? v : 'all', ruleOk = v => v === 'all' || v === 'guns' || v === 'toss' || code(v) ? v : 'all';
export function deal(v){ v = choiceOk(v); if (v === 'rnd') v = any(['all', 'guns', 'toss', 'one:any']); return v === 'one:any' ? any(GUNS) : v; }   // a choice becomes a rule
export const oneGun = w => code(w), swaps = w => !w || w === 'all' || w === 'guns', throwing = w => !w || w === 'all' || w === 'toss';
export const ruleName = w => code(w) ? 'Everybody has the same gun: ' + gunIn(w).gun : w === 'guns' || w === 'toss' ? LABEL[w] : '';
const kept = {};
export function arms(w, t, g){   // the numbers for piece t with its gun g, under this rule
  const k = w === 'toss' || code(w) ? w + t : ''; if (!k) return ARMS[t][g]; if (kept[k]) return kept[k];
  const {hp, sp, ab, cd} = STATS[t]; if (w === 'toss') return kept[k] = {hp, sp, ab, cd, none:true, gun:TOSS[t].name, dmg:1, rate:1, rl:1, pel:1, spr:.02, mag:1, up:0, side:0, back:1, want:TOSS[t].want, g:[.2, .2, .3]};   // no gun. An upgrade of dmg, rate or rl counts for the throwing arm
  const st = gunIn(w), from = w[4]; return kept[k] = {...st, hp, sp, ab, cd, from, snd:st.snd || from, want:st.want || {b:15, k:4}[from] || 8};   // from: whose gun it really is
}
export function fillRules(sel){   // the choices, in a menu
  for (const k in LABEL) sel.add(new Option(LABEL[k], k)); const g = document.createElement('optgroup'); g.label = SAME; g.append(new Option('Surprise us', 'one:any')); for (const c of GUNS) g.append(new Option(gunIn(c).gun, c)); sel.add(g);
}
