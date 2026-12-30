/* FPS Chess: what every piece fights with. Only numbers, so they are easy to find and change.
   Online, whoever shoots works out the damage, so changing anything here means both players need the new version: raise NETV in game.js.

   hp, sp: health and speed (metres a second)     dmg, rate, pel, spr: damage, seconds between shots, pellets in a shot, spread
   mag, rl: shots before a reload, and how long that takes      spin: how long the barrels need before the first shot
   up, side: how far one shot pushes the aim up and sideways (radians). The aim comes back by itself
   back: how hard the gun jumps in your hands     ab, cd: ability and the seconds before it is ready again     g: size of the gun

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
