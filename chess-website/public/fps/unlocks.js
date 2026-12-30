import { PAINTS } from './paint-art.js';
import { CHARMS, POPS, SHOTS } from './trinkets.js';
/* Blunderground: everything in the Locker that opens with a level, in one list. Used for the line at the top of the Locker, the "new" marks and the small message after a new level.
   A new kind of thing: a line in KINDS. say: how it sounds in a sentence, "Level 9 opens Lightning shots". tab: where in the Locker it is. Solid gold is not in here, that takes kills. */
const KINDS = [['paint', PAINTS, n => n + ' paint'], ['more', CHARMS, n => 'the ' + n.toLowerCase() + ' charm'], ['shots', SHOTS, n => n + ' shots'], ['shots', POPS, n => n + ' for whoever you beat']];
let list = null;
export const goods = () => list || (list = KINDS.flatMap(([tab, l, say], kind) => l.filter(o => o.lv > 1 && Number.isFinite(o.lv)).map(o => ({tab, kind, id:o.id, lv:o.lv, name:o.name, say:say(o.name)}))).sort((a, b) => a.lv - b.lv));
export function nextUp(level){ const l = goods(), n = l.find(o => o.lv > level); return n ? l.filter(o => o.lv === n.lv) : []; }   // what the next level that opens something opens
