// The daily streak as friends see it. The days are saved by the browser (public/js/streak-core.js, 'chessfile.streak').
// Only the length of the last run and its last day leave the server. The friend's browser knows what day it is, and works out if the flame still burns.
const weekend = d => (d + 4) % 7 % 6 === 0;   // 1 January 1970 was a Thursday

const daysOf = val => [...new Set(Array.isArray(val && val.d) ? val.d.filter(d => Number.isInteger(d) && d > 0 && d < 1e5) : [])].sort((a, b) => b - a);   // newest first
const joined = (later, day) => { let d = later - 1; while (d > day && weekend(d)) d--; return d === day; };   // a missed Saturday or Sunday does not end it

export function flameOf(val) {
  const days = daysOf(val);
  if (!days.length) return null;
  let n = 1;
  while (n < days.length && joined(days[n - 1], days[n])) n++;
  return { n, last: days[0] };
}
// the longest streak ever, for achievements
export function bestRun(val) {
  let best = 0, n = 0;
  daysOf(val).forEach((d, i, days) => { n = i && joined(days[i - 1], d) ? n + 1 : 1; best = Math.max(best, n); });
  return best;
}

// for a query on kv: leaves out the streak of a player who hides the flame in Settings
export const FLAME_SHOWN = "NOT (kv.k = 'chessfile.streak' AND EXISTS (SELECT 1 FROM kv s WHERE s.user_id = kv.user_id AND s.k = 'chessfile.settings' AND json_extract(s.v, '$.streak') = 0))";
