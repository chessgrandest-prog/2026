import { FINISHERS } from './finishers.js'; import { CHARMS } from './trinkets.js'; import { tally } from './record.js';
/* Blunderground: what only the ranked ladder gives. Two finishers, a charm for every rank you end a season with, and one for winning a season.
   The server counts (earned() in accounts/seasons.js), and learnRank() in record.js keeps its answer next to the other numbers that open things:
     rw matches won, rt the best rank ever reached, re the best rank at the end of a season (1 to 5), rn seasons won.
   A lock is {by, n}, in lock for a finisher and in the thing itself for a charm. All of it is only looks. */
export const opened = o => !o || !o.by || (tally()[o.by] || 0) >= o.n;
export const RANKED = ['rw', 'rt', 're', 'rn'];
export const locks = () => [...FINISHERS.filter(f => f.lock && RANKED.includes(f.lock.by)).map(f => ({name:f.name, kind:'finisher', by:f.lock.by, n:f.lock.n, how:f.lock.text})), ...CHARMS.filter(c => RANKED.includes(c.by)).map(c => ({name:c.name, kind:'charm', by:c.by, n:c.n, how:c.how}))];
export const rewards = () => [...locks().map(l => ({name:l.name, how:(l.kind === 'finisher' ? 'Finisher. ' : 'Charm. ') + l.how, r:l.by === 'rt' || l.by === 're' ? l.n : l.by === 'rn' ? 5 : 0, crown:l.by === 'rn', has:t => (t[l.by] || 0) >= l.n, far:t => l.by === 'rw' ? (t.rw || 0) + ' of ' + l.n : ''})),
  {name:'Grandmurderer of the month', how:'A title for your profile. Win a season', r:5, crown:true, has:t => (t.rn || 0) > 0}];
