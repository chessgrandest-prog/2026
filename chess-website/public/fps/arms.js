/* FPS Chess: what every piece fights with. Only numbers, so they are easy to find and change.
   Online, whoever shoots works out the damage, so changing anything here means both players need the new version: raise NETV in game.js.

   hp, sp: health and speed (metres a second)     dmg, rate, pel, spr: damage, seconds between shots, pellets in a shot, spread
   mag, rl: shots before a reload, and how long that takes      spin: how long the barrels need before the first shot
   up, side: how far one shot pushes the aim up and sideways (radians). The aim comes back by itself
   back: how hard the gun jumps in your hands     ab, cd: ability and the seconds before it is ready again     g: size of the gun

   note: one line for whoever is choosing. want: how far away a bot likes to be. snd: the sound, if it is not the piece's own
   near, far, low: the best distance. Up to near metres a shot does all of its damage, from far on only low times that, and in between it fades. Without them distance changes nothing, see power()
   scope: how many times bigger everything looks through it, see scope.js. Bots don't use it, and it doesn't change what a shot does
   charge: spins up again before every shot. pierce: how many it goes through. col: the color of its trail

   The numbers come from letting bots fight every matchup thousands of times, with an average aim and with a good one, until every
   piece had a fair chance against every other. Before that the king won all of its fights and the pawn one in ten. */
export const STATS = {
  p:{hp:90, sp:6.6, dmg:17, rate:.34, pel:1, spr:.01, mag:12, rl:1.1, up:.016, side:.004, back:1, ab:'sprint', cd:6, near:11, far:22, low:.75, gun:'Pistol', g:[.05,.08,.42]},
  n:{hp:95, sp:6, dmg:9.5, rate:.14, pel:1, spr:.03, mag:30, rl:1.6, up:.0055, side:.004, back:.6, ab:'leap', cd:5, near:8, far:17, low:.6, gun:'SMG', g:[.06,.08,.55]},
  b:{hp:75, sp:5.4, dmg:36, rate:1.1, pel:1, spr:.002, mag:5, rl:2.2, up:.05, side:.008, back:2.2, bolt:'bolt', scope:4, ab:'dash', cd:4, gun:'Sniper rifle', g:[.04,.04,1]},
  r:{hp:160, sp:4.2, dmg:8, rate:.09, pel:1, spr:.05, mag:90, rl:2.8, spin:.35, up:.003, side:.003, back:.45, ab:'wall', cd:9, near:13, far:24, low:.7, gun:'Minigun', g:[.12,.12,.7]},
  q:{hp:105, sp:6.2, dmg:6.7, rate:.13, pel:1, spr:.02, mag:30, rl:1.8, up:.006, side:.003, back:.7, ab:'blink', cd:5, near:12, far:24, low:.7, gun:'Assault rifle', g:[.06,.08,.85]},
  k:{hp:130, sp:4.5, dmg:3.4, rate:.9, pel:8, spr:.07, mag:6, rl:2.4, up:.04, side:.01, back:1.9, bolt:'pump', ab:'shield', cd:10, near:6, far:13, low:.45, gun:'Shotgun', g:[.1,.07,.8]}
};
/* The other guns of every piece. Only what differs from the piece above: health, speed and ability stay the same whatever it holds.
   They are meant to be as strong as the first one and to feel different, so test a change with bots (tests/guns.cjs). guns.js draws them. */
const ALT = {
  p:[{id:'rev', gun:'Revolver', near:14, far:28, low:.75, note:'Six slow, heavy shots.', dmg:25, rate:.7, spr:.006, mag:6, rl:1.9, up:.042, side:.008, back:1.8, want:11, snd:'rev', g:[.05, .1, .42]},
     {id:'blun', gun:'Blunderbuss', near:6, far:13, low:.45, note:'A handful of nails, up close.', dmg:7, rate:1.15, pel:8, spr:.075, mag:2, rl:1.5, up:.05, side:.012, back:2.1, want:4, snd:'blun', g:[.1, .1, .6]}],
  n:[{id:'xbow', gun:'Crossbow', near:0, far:0, note:'One bolt at a time. Make it count.', dmg:33, rate:.5, spr:.004, mag:1, rl:1.05, up:.022, side:.004, back:1.3, want:12, snd:'xbow', stick:true, g:[.4, .1, .62]},
     {id:'sawn', gun:'Sawn-off shotgun', near:4, far:10, low:.35, note:'Leap in, two barrels, leap out.', dmg:7, rate:.5, pel:8, spr:.085, mag:2, rl:1.6, up:.05, side:.012, back:2, want:4, snd:'blun', g:[.09, .08, .48]}],
  b:[{id:'mark', gun:'Hunting rifle', near:18, far:34, low:.75, note:'Less punch, twice as fast.', dmg:25, rate:.55, spr:.006, mag:10, rl:2, up:.026, side:.006, back:1.3, bolt:'', scope:2.5, snd:'mark', g:[.05, .08, .95]}],
  r:[{id:'rail', gun:'Rail gun', near:0, far:0, note:'Hold to charge. Goes through two at once.', dmg:42, rate:.7, spr:.004, mag:4, rl:2.6, spin:.55, charge:true, pierce:1, up:.05, side:.008, back:2.2, want:13, snd:'rail', col:0x8fe3ff, g:[.12, .13, .9]}],
  q:[{id:'beam', gun:'Laser rifle', near:13, far:26, low:.7, note:'No kick at all, but it runs hot.', dmg:3, rate:.055, spr:.006, mag:44, rl:2, up:0, side:0, back:.25, snd:'beam', col:0xff6fd0, beam:true, g:[.08, .1, .8]}],
  k:[{id:'hand', gun:'Royal magnum', near:10, far:20, low:.65, note:'One very loud bullet instead of eight.', dmg:24, rate:1.35, pel:1, spr:.02, mag:5, rl:2.2, up:.07, side:.012, back:2.4, bolt:'', want:8, snd:'mag', g:[.06, .12, .5]}]
};
const NOTE = {p:'Steady at any range.', n:'Thirty shots in four seconds.', b:'Slow, and it hurts.', r:'Takes a moment to spin up. Then it rains.', q:'Good at everything, naturally.', k:'Best discussed face to face.'};
export const ARMS = Object.fromEntries(Object.entries(STATS).map(([t, st]) => [t, [{...st, note:NOTE[t]}, ...ALT[t].map(a => ({...st, bolt:'', spin:0, ...a}))]]));   // every gun of every piece, the usual one first
/* What every piece throws, see throws.js. One throw, and then cd seconds before the next.
   v, g, up: how fast it leaves the hand, how quickly it falls, and how far above the crosshair it starts (radians)     r: its size     life: seconds before it is gone
   fuse, far: seconds before it explodes, and how many metres away that hurts     hops, keep: how often it bounces, and the speed it keeps
   n, fan: how many at once, and the angle between them     stick: stays in what it hits     roll, slow: along the floor     through: does not stop for anybody
   only: cd when there is nothing but throwing (rules.js), want: how far away a bot likes to be then
   die: what the announcer says     name: in the list, one: in a sentence, did: in the news, "Gary blew up Bertha" */
export const TOSS = {
  p:{name:'Grenade', one:'grenade', did:'blew up', dmg:64, far:3.8, fuse:1.3, v:15, g:16, up:.16, r:.12, keep:.35, life:4, cd:10, only:2.8, want:9, die:'Death by grenade'},
  n:{name:'Horseshoe', one:'horseshoe', did:'shod', dmg:30, v:26, g:9, up:.03, r:.15, hops:2, keep:.8, life:3, cd:8, only:1.1, want:9, die:'Death by horseshoe'},
  b:{name:'Throwing knives', one:'handful of knives', did:'pinned', dmg:19, n:3, fan:.05, v:32, g:6, up:.015, r:.06, stick:true, life:4, cd:8, only:1.7, want:8, die:'Death by throwing knife'},
  r:{name:'Boulder', one:'boulder', did:'rolled over', dmg:56, v:13, g:20, up:0, r:.5, roll:true, slow:.22, through:true, keep:.75, life:3.5, cd:12, only:2.6, want:6, die:'Death by boulder'},
  q:{name:'Sticky crown', one:'sticky crown', did:'crowned', dmg:68, far:3.4, fuse:1.2, stick:true, v:21, g:12, up:.05, r:.12, life:4, cd:12, only:2.8, want:9, die:'Death by crown'},
  k:{name:'Scepter', one:'bouncing scepter', did:'knighted', dmg:24, v:23, g:10, up:.03, r:.14, hops:5, keep:.88, life:5, cd:12, only:1.45, want:7, die:'Death by scepter'}
};
/* Only in one mode each, see KINDS in ffa.js. reach: claws, and how many metres they reach. climb: how fast it goes up a wall */
export const ZOMBIE = {...STATS.p, bolt:'', id:'claw', gun:'Claws', hp:90, sp:6, dmg:6, rate:.55, pel:6, spr:.2, near:0, far:0, mag:1, rl:0, spin:0, up:0, side:0, back:.8, ab:'leap', cd:4, reach:2.5, climb:4.4, want:.2, snd:'claw', g:[.3, .2, .5]};
/* Infection: what kind of zombie. size: times the usual height and width. tell: what it says next to the key. The numbers are checked by the host like those of any gun (mods.js) */
export const JOBS = {
  0:{...ZOMBIE, name:'Walker', tell:'Leaps far', size:1},
  1:{...ZOMBIE, name:'Runner', tell:'Fast, but falls over', size:.82, hp:52, sp:7.5, dmg:4.2, rate:.5, cd:5.5},
  2:{...ZOMBIE, name:'Brute', tell:'Slow, and hard to stop', size:1.32, hp:195, sp:4.7, dmg:11, rate:.8, back:1.4, reach:2.9, climb:3.4, cd:7},
  3:{...ZOMBIE, name:'Screamer', tell:'Screams, and shows who is near', size:.96, hp:78, sp:5.8, dmg:5, ab:'scream', cd:15}
};
export const ONE = {...ARMS.b[0], dmg:120, hs:1};   // One shot: more than any bishop has
export const power = (st, d) => !st.far || d <= st.near ? 1 : d >= st.far ? st.low : 1 - (1 - st.low) * (d - st.near) / (st.far - st.near);   // what is left of a shot after d metres
export const ORDER = 'pnbrqk', gunNo = (t, g) => Number.isInteger(g) && g > 0 && g < ARMS[t].length ? g : 0;   // the choices are kept as six digits in this order
