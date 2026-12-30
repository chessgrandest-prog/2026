/* FPS Chess: what every piece fights with. Only numbers, so they are easy to find and change.
   Online, whoever shoots works out the damage, so changing anything here means both players need the new version: raise NETV in game.js.

   hp, sp: health and speed (metres a second)     dmg, rate, pel, spr: damage, seconds between shots, pellets in a shot, spread
   mag, rl: shots before a reload, and how long that takes      spin: how long the barrels need before the first shot
   up, side: how far one shot pushes the aim up and sideways (radians). The aim comes back by itself
   back: how hard the gun jumps in your hands     ab, cd: ability and the seconds before it is ready again     g: size of the gun

   note: one line for whoever is choosing. want: how far away a bot likes to be. snd: the sound, if it is not the piece's own
   charge: spins up again before every shot. pierce: how many it goes through. col: the color of its trail

   The numbers come from letting bots fight every matchup thousands of times, with an average aim and with a good one, until every
   piece had a fair chance against every other. Before that the king won all of its fights and the pawn one in ten. */
export const STATS = {
  p:{hp:90, sp:6.6, dmg:17, rate:.34, pel:1, spr:.01, mag:12, rl:1.1, up:.016, side:.004, back:1, ab:'sprint', cd:6, gun:'Pistol', g:[.05,.08,.42]},
  n:{hp:95, sp:6, dmg:9.5, rate:.14, pel:1, spr:.03, mag:30, rl:1.6, up:.0055, side:.004, back:.6, ab:'leap', cd:5, gun:'SMG', g:[.06,.08,.55]},
  b:{hp:75, sp:5.4, dmg:36, rate:1.1, pel:1, spr:.002, mag:5, rl:2.2, up:.05, side:.008, back:2.2, bolt:'bolt', ab:'dash', cd:4, gun:'Sniper rifle', g:[.04,.04,1]},
  r:{hp:150, sp:4.2, dmg:8, rate:.09, pel:1, spr:.05, mag:90, rl:2.8, spin:.35, up:.003, side:.003, back:.45, ab:'wall', cd:9, gun:'Minigun', g:[.12,.12,.7]},
  q:{hp:105, sp:6.2, dmg:6.7, rate:.13, pel:1, spr:.02, mag:30, rl:1.8, up:.006, side:.003, back:.7, ab:'blink', cd:5, gun:'Assault rifle', g:[.06,.08,.85]},
  k:{hp:130, sp:4.5, dmg:3.4, rate:.9, pel:8, spr:.07, mag:6, rl:2.4, up:.04, side:.01, back:1.9, bolt:'pump', ab:'shield', cd:10, gun:'Shotgun', g:[.1,.07,.8]}
};
/* The other guns of every piece. Only what differs from the piece above: health, speed and ability stay the same whatever it holds.
   They are meant to be as strong as the first one and to feel different, so test a change with bots (tests/guns.cjs). guns.js draws them. */
const ALT = {
  p:[{id:'rev', gun:'Revolver', note:'Six slow, heavy shots.', dmg:25, rate:.7, spr:.006, mag:6, rl:1.9, up:.042, side:.008, back:1.8, want:11, snd:'rev', g:[.05, .1, .42]},
     {id:'blun', gun:'Blunderbuss', note:'A handful of nails, up close.', dmg:7, rate:1.15, pel:8, spr:.075, mag:2, rl:1.5, up:.05, side:.012, back:2.1, want:4, snd:'blun', g:[.1, .1, .6]}],
  n:[{id:'xbow', gun:'Crossbow', note:'One bolt at a time. Make it count.', dmg:33, rate:.5, spr:.004, mag:1, rl:1.05, up:.022, side:.004, back:1.3, want:12, snd:'xbow', stick:true, g:[.4, .1, .62]},
     {id:'sawn', gun:'Sawn-off shotgun', note:'Leap in, two barrels, leap out.', dmg:7, rate:.5, pel:8, spr:.085, mag:2, rl:1.6, up:.05, side:.012, back:2, want:4, snd:'blun', g:[.09, .08, .48]}],
  b:[{id:'mark', gun:'Hunting rifle', note:'Less punch, twice as fast.', dmg:25, rate:.55, spr:.006, mag:10, rl:2, up:.026, side:.006, back:1.3, bolt:'', snd:'mark', g:[.05, .08, .95]}],
  r:[{id:'rail', gun:'Rail gun', note:'Hold to charge. Goes through two at once.', dmg:42, rate:.7, spr:.004, mag:4, rl:2.6, spin:.55, charge:true, pierce:1, up:.05, side:.008, back:2.2, want:13, snd:'rail', col:0x8fe3ff, g:[.12, .13, .9]}],
  q:[{id:'beam', gun:'Laser rifle', note:'No kick at all, but it runs hot.', dmg:3, rate:.055, spr:.006, mag:44, rl:2, up:0, side:0, back:.25, snd:'beam', col:0xff6fd0, beam:true, g:[.08, .1, .8]}],
  k:[{id:'hand', gun:'Royal magnum', note:'One very loud bullet instead of eight.', dmg:24, rate:1.35, pel:1, spr:.02, mag:5, rl:2.2, up:.07, side:.012, back:2.4, bolt:'', want:8, snd:'mag', g:[.06, .12, .5]}]
};
const NOTE = {p:'Steady at any range.', n:'Thirty shots in four seconds.', b:'Slow, and it hurts.', r:'Takes a moment to spin up. Then it rains.', q:'Good at everything, naturally.', k:'Best discussed face to face.'};
export const ARMS = Object.fromEntries(Object.entries(STATS).map(([t, st]) => [t, [{...st, note:NOTE[t]}, ...ALT[t].map(a => ({...st, bolt:'', spin:0, ...a}))]]));   // every gun of every piece, the usual one first
/* Only in one mode each, see KINDS in ffa.js. reach: claws, and how many metres they reach. climb: how fast it goes up a wall */
export const ZOMBIE = {...STATS.p, bolt:'', id:'claw', gun:'Claws', hp:90, sp:6, dmg:6, rate:.55, pel:6, spr:.2, mag:1, rl:0, spin:0, up:0, side:0, back:.8, ab:'leap', cd:4, reach:2.5, climb:4.4, want:.2, snd:'claw', g:[.3, .2, .5]};
export const ONE = {...ARMS.b[0], dmg:120, hs:1};   // One shot: more than any bishop has
export const ORDER = 'pnbrqk', gunNo = (t, g) => Number.isInteger(g) && g > 0 && g < ARMS[t].length ? g : 0;   // the choices are kept as six digits in this order
