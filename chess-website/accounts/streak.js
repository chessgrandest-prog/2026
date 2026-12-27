// The daily streak as friends see it. The days are saved by the browser (public/js/streak-core.js, 'chessfile.streak').
// Only the length of the last run and its last day leave the server. The friend's browser knows what day it is, and works out if the flame still burns.
const weekend = d => (d + 4) % 7 % 6 === 0;   // 1 January 1970 was a Thursday

export function flameOf(val) {
  const days = [...new Set(Array.isArray(val && val.d) ? val.d.filter(d => Number.isInteger(d) && d > 0 && d < 1e5) : [])].sort((a, b) => b - a);
  if (!days.length) return null;
  let n = 1;
  for (; n < days.length; n++) {   // a missed Saturday or Sunday does not end it
    let d = days[n - 1] - 1; while (d > days[n] && weekend(d)) d--;
    if (d !== days[n]) break;
  }
  return { n, last: days[0] };
}

// for a query on kv: leaves out the streak of a player who hides the flame in Settings
export const FLAME_SHOWN = "NOT (kv.k = 'chessfile.streak' AND EXISTS (SELECT 1 FROM kv s WHERE s.user_id = kv.user_id AND s.k = 'chessfile.settings' AND json_extract(s.v, '$.streak') = 0))";
