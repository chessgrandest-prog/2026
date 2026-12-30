/* Blunderground: the jobs of the day. Everybody gets the same three: an easy one, one for a weapon and one for a mode.
   Only the list and the choice, without anything else, because the server (accounts/fps.js) reads this file as well.

   To add a job: a line in EASY, ARMED or MODES. text: with the number written out. n: how many. What counts is one of
     kill: kills. by: with what, a gun as in PARTS (paint.js) or t: and the piece that throws it. in: only in these modes. head: only headshots
     win: fights won. in: which. as: only as this piece     flag: flags raised     wave: a wave to reach
   Every one of them has to be possible alone against bots. An id must never get another meaning on the same day. */
const DUELS = ['solo', 'duel', 'chess', 'rank'];
export const EASY = [
  {id:'pawns', text:'Bury 25 pawns in Survival', kill:1, in:['surv', 'coop'], n:25},
  {id:'wave', text:'Reach wave 6 in Survival', wave:1, n:6},
  {id:'heads', text:'Get five headshots', kill:1, head:1, n:5},
  {id:'wins', text:'Win two duels', win:1, in:DUELS, n:2},
  {id:'any', text:'Get 15 kills. Anywhere, anyhow', kill:1, n:15},
  {id:'heads2', text:'Behead ten pawns in Survival', kill:1, head:1, in:['surv', 'coop'], n:10}
];
const arm = (by, n, what) => ({id:'arm-' + by, text:'Get ' + what, kill:1, by, n});
export const ARMED = [
  arm('t:n', 5, 'five kills with a horseshoe'), arm('b', 8, 'eight kills with the sniper rifle'), arm('t:p', 5, 'five kills with a grenade'), arm('k', 10, 'ten kills with the shotgun'),
  arm('xbow', 8, 'eight kills with the crossbow'), arm('t:r', 4, 'four kills with a boulder'), arm('r', 12, 'twelve kills with the minigun'), arm('rev', 8, 'eight kills with the revolver'),
  arm('t:b', 5, 'five kills with throwing knives'), arm('beam', 10, 'ten kills with the laser rifle'), arm('n', 10, 'ten kills with the SMG'), arm('sawn', 8, 'eight kills with the sawn-off shotgun'),
  arm('t:q', 5, 'five kills with a sticky crown'), arm('p', 10, 'ten kills with the pawn\u2019s pistol'), arm('rail', 8, 'eight kills with the rail gun'), arm('blun', 8, 'eight kills with the blunderbuss'),
  arm('t:k', 4, 'four kills with a scepter'), arm('q', 12, 'twelve kills with the assault rifle'), arm('mark', 8, 'eight kills with the hunting rifle'), arm('hand', 8, 'eight kills with the royal magnum')
];
export const MODES = [
  {id:'ffa', text:'Get ten kills in a free-for-all', kill:1, in:['ffa'], n:10},
  {id:'team', text:'Win a team deathmatch', win:1, in:['team'], n:1},
  {id:'chess', text:'Win three captures in chess', win:1, in:['chess'], n:3},
  {id:'one', text:'Get six kills in One shot', kill:1, in:['one'], n:6},
  {id:'flags', text:'Raise two flags', flag:1, n:2},
  {id:'pawn', text:'Win a duel as the pawn', win:1, in:DUELS, as:'p', n:1},
  {id:'zom', text:'Get eight kills in Infection', kill:1, in:['zom'], n:8},
  {id:'promo', text:'Win a game of Promotion', win:1, in:['promo'], n:1},
  {id:'giant', text:'Get six kills in Giant queen', kill:1, in:['giant'], n:6},
  {id:'hide', text:'Win a game of Hide and Seek', win:1, in:['hide'], n:1},
  {id:'run', text:'Finish an obstacle run', win:1, in:['run'], n:1},
  {id:'cup', text:'Win a Duel cup', win:1, in:['cup'], n:1},
  {id:'king', text:'Win two duels as the king', win:1, in:DUELS, as:'k', n:2}
];
export const PAY = 10, ALL = 'all', ALL_PAY = 20;   // XP for each, and on top of that for all three. Under the daily limit of the site, like everything
function pick(list, day, salt){   // every job of a list comes by once before any of them comes again
  const n = list.length, l = list.map((_, i) => i); let s = (Math.floor(day / n) * 7919 + salt) >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let i = n - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return list[l[day % n]];
}
export const jobsOf = day => [pick(EASY, day, 11), pick(ARMED, day, 23), pick(MODES, day, 37)];
/* what one thing that happened is worth for a job. e: {kill, head, by, in} for a kill, {end, in, won, as, flags, wave} for the end of a fight */
export function counts(job, e){
  if (job.in && !job.in.includes(e.in)) return 0;
  if (job.kill) return e.kill && (!job.head || e.head) && (!job.by || job.by === e.by) ? 1 : 0;
  if (!e.end) return 0; if (job.win) return e.won && (!job.as || job.as === e.as) ? 1 : 0; return job.flag ? e.flags || 0 : 0;
}
export const reaches = (job, e) => job.wave && e.end && (e.in === 'surv' || e.in === 'coop') ? e.wave || 0 : 0;   // jobs where only the best one counts
