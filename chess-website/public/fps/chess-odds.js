/* Blunderground: how often each piece wins a duel, in percent, from 320 fights between two equal bots for every pair in every arena.
   MADE BY A SCRIPT: node odds.cjs 320, then node write-odds.cjs (in the tests folder of this update). Run it again after changing arms.js, the arenas or how bots fight,
   or the bot plays chess with old numbers. Rows: the attacker, columns: who defends, both in the order pawn, knight, bishop, rook, queen, king. */
export const ODDS = {
  station:[[50, 45, 55, 54, 38, 47], [55, 50, 50, 63, 51, 57], [45, 50, 50, 58, 41, 52], [46, 38, 42, 50, 53, 75], [62, 49, 59, 47, 50, 54], [53, 43, 48, 25, 46, 50]],
  graveyard:[[50, 44, 58, 66, 57, 44], [56, 50, 52, 69, 55, 59], [42, 48, 50, 73, 54, 43], [34, 31, 28, 50, 38, 50], [43, 45, 46, 63, 50, 52], [56, 41, 57, 50, 48, 50]],
  rooftop:[[50, 45, 63, 67, 57, 48], [55, 50, 50, 72, 57, 58], [38, 50, 50, 74, 55, 40], [33, 28, 26, 50, 40, 55], [43, 43, 45, 60, 50, 49], [52, 42, 60, 45, 51, 50]],
  library:[[50, 47, 58, 53, 43, 48], [53, 50, 57, 66, 54, 52], [42, 43, 50, 61, 48, 44], [47, 34, 39, 50, 55, 65], [58, 46, 53, 45, 50, 55], [52, 48, 56, 35, 45, 50]]
};
