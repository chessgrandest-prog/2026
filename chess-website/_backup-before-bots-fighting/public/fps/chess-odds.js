/* Blunderground: how often each piece wins a duel, in percent, from 320 fights between two equal bots for every pair in every arena.
   MADE BY A SCRIPT: node odds.cjs 320, then node write-odds.cjs (in the tests folder of this update). Run it again after changing arms.js, the arenas or how bots fight,
   or the bot plays chess with old numbers. Rows: the attacker, columns: who defends, both in the order pawn, knight, bishop, rook, queen, king. */
export const ODDS = {
  station:[[50, 28, 61, 53, 40, 25], [72, 50, 53, 70, 65, 39], [39, 47, 50, 60, 27, 34], [47, 30, 40, 50, 55, 79], [60, 35, 73, 45, 50, 38], [75, 61, 66, 21, 62, 50]],
  graveyard:[[50, 37, 62, 71, 58, 24], [63, 50, 60, 80, 75, 38], [38, 40, 50, 69, 54, 28], [29, 20, 31, 50, 43, 51], [42, 25, 46, 58, 50, 33], [76, 62, 73, 49, 67, 50]],
  rooftop:[[50, 32, 68, 71, 57, 26], [68, 50, 62, 76, 75, 42], [32, 38, 50, 73, 48, 28], [29, 24, 28, 50, 48, 55], [43, 25, 52, 53, 50, 32], [74, 58, 72, 45, 68, 50]],
  library:[[50, 31, 62, 58, 41, 33], [69, 50, 63, 63, 63, 47], [38, 38, 50, 63, 27, 28], [43, 37, 37, 50, 54, 67], [59, 37, 73, 46, 50, 42], [67, 53, 72, 33, 58, 50]]
};
