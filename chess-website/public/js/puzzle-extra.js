/* Three more puzzle modes, played with the same board, clock panel and result card as Puzzle Rush:
     surv    Borrowed Time     every solve adds seconds, every mistake takes some away
     daily   Daily Dozen       the same twelve puzzles for everyone on a given date, against a stopwatch
     grave   Puzzle Graveyard  puzzles you got wrong anywhere come back until you have solved them on three separate visits
   Loaded before the main script in index.html. That script spreads XRUNS into its RUN_KINDS and calls the
   hooks below (dur, prepare, solved, missed, clock, ended, result ...) while a run is played.

   Saved on this device, and synced with the account:
     'chessfile.runs'        one new key, 'surv|1|3' = best Borrowed Time score. It must not start with 'rush|' (see puzzle-modes.js).
     'chessfile.puz.graves'  [{p:{id, fen, moves, rating, themes}, n:clean solves so far, due:ms, at:ms}]
     'chessfile.puz.daily'   {'2026-12-26': {ms, miss, marks:'1101...'}}, the first finished run of each day */

// ----- small helpers -----
const xOn = r => !!r && Object.prototype.hasOwnProperty.call(XRUNS, r.kind);
const xIs = kind => Object.prototype.hasOwnProperty.call(XRUNS, kind);
const xCfg = kind => xIs(kind) ? {kind, mins:XRUNS[kind].mins, strikes:3, mate:1} : null;
const xMany = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
const xClock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const xButton = (box, text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'xBtn'; b.textContent = text; b.onclick = fn; box.appendChild(b); return b; };

// ----- Borrowed Time -----
const SURV = {start:60000, cap:120000, solve:4000, combo:5, comboMs:6000, comboStep:2000, comboMax:12000, miss:10000};
const survLeft = r => r.dur - (performance.now() - r.t0);
function survAdd(r, ms){   // the bank is capped, so nobody can hoard an hour on the easy ones
  const left = survLeft(r), next = Math.min(SURV.cap, left + ms);
  r.dur += next - left; r.gain = ms; r.gainAt = performance.now();
}
const survBonus = combo => combo % SURV.combo ? 0 : Math.min(SURV.comboMax, SURV.comboMs + (combo / SURV.combo - 1) * SURV.comboStep);

// ----- Puzzle Graveyard -----
const GRAVE_KEY = 'chessfile.puz.graves', GRAVE_MAX = 120, GRAVE_VISIT = 20, DAY = 864e5;
const GRAVE_WAIT = [DAY * .8, DAY * 4];   // after the first and second clean solve; the third lays the puzzle to rest
function graves(){   // read fresh each time, because signing in can replace it
  const a = lsGet(GRAVE_KEY, []);
  return Array.isArray(a) ? a.filter(g => g && g.p && g.p.id && typeof g.p.fen === 'string' && Array.isArray(g.p.moves) && Array.isArray(g.p.themes)) : [];
}
const gravesDue = () => { const now = Date.now(); return graves().filter(g => !(g.due > now)).sort((a, b) => (a.due || 0) - (b.due || 0)); };
let graveOnly = null;   // {name, theme}: dig up one theme only, from the Stats tab. Picking the Graveyard itself clears it.
const graveQueue = theme => { const t = theme || graveOnly && graveOnly.theme; return gravesDue().filter(g => !t || g.p.themes.includes(t)); };
function graveBury(p){   // called for every puzzle missed in any mode. Missing it again starts its count over.
  if (!p || !p.id) return;
  const list = graves().filter(g => g.p.id !== p.id), now = Date.now();
  list.push({p:{id:p.id, fen:p.fen, moves:p.moves, rating:p.rating, themes:p.themes}, n:0, due:now, at:now});
  lsSet(GRAVE_KEY, list.slice(-GRAVE_MAX));
}
function graveVisit(id, clean){   // returns true when the puzzle is finished with
  const list = graves(), g = list.find(x => x.p.id === id);
  if (!g) return false;
  g.n = clean ? (g.n || 0) + 1 : 0;
  const rest = g.n > GRAVE_WAIT.length;
  g.due = Date.now() + GRAVE_WAIT[Math.max(0, Math.min(GRAVE_WAIT.length, g.n) - 1)];
  lsSet(GRAVE_KEY, rest ? list.filter(x => x !== g) : list);
  return rest;
}
function graveNext(){   // when the next puzzle comes back, in words
  const due = Math.min(...graves().map(g => g.due || 0)), h = Math.ceil((due - Date.now()) / 36e5);
  return h <= 1 ? 'within the hour' : h < 36 ? 'in about ' + h + ' hours' : 'in about ' + Math.round(h / 24) + ' days';
}
function graveOpen(){ const s = $('puzKind'); s.value = 'grave'; s.dispatchEvent(new Event('change', {bubbles:true})); }

// ----- Daily Dozen -----
const DAILY_KEY = 'chessfile.puz.daily', DAILY_SET_KEY = 'chessfile.puz.dailyset', DAILY_MISS = 15000, DAILY_KEEP = 90;
const DAILY_RATINGS = [600, 700, 850, 1000, 1100, 1250, 1400, 1500, 1650, 1800, 1950, 2100];
const dayName = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dailyLog = () => { const o = lsGet(DAILY_KEY, {}); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; };
function dailyStreak(){   // days in a row, still alive if only today is missing
  const log = dailyLog(), d = new Date(); let n = 0;
  d.setHours(12, 0, 0, 0);
  if (!log[dayName(d)]) d.setDate(d.getDate() - 1);
  while (log[dayName(d)]){ n++; d.setDate(d.getDate() - 1); }
  return n;
}
function dayRandom(day){   // the same numbers for everyone who types in the same date
  let h = 2166136261;
  for (const c of 'blunderland ' + day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = h + 0x6D2B79F5 | 0;
    let t = Math.imul(h ^ h >>> 15, 1 | h);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function dailyChoose(list){   // easiest first. Ties go by id, so the order the rows arrive in does not matter
  const left = list.slice(), out = [];
  for (const want of DAILY_RATINGS){
    left.sort((a, b) => Math.abs(a.rating - want) - Math.abs(b.rating - want) || (a.id < b.id ? -1 : 1));
    const i = left.findIndex(puzLegal);
    if (i < 0) break;
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}
async function dailyFetch(day){
  const have = lsGet(DAILY_SET_KEY, null);
  if (have && have.day === day && Array.isArray(have.list) && have.list.length === DAILY_RATINGS.length) return have.list;
  const head = await puzFetch(0, 4095);
  if (head.status !== 206) throw new Error('range request not honoured');
  const cols = puzCols(head.text.slice(0, Math.max(0, head.text.indexOf('\n'))));
  // Browsers can disagree a little about the file size (puzSize sometimes has to estimate it), so round it down well past that.
  const size = head.total || await puzSize(), round = 4 * 1024 * 1024;
  const from = Math.floor(dayRandom(day)() * Math.max(1, (size > round * 2 ? Math.floor(size / round) * round : size) - PUZ_CHUNK));
  const r = await puzFetch(from, from + PUZ_CHUNK - 1);
  if (r.status !== 206) throw new Error('range request not honoured');
  const list = dailyChoose(r.text.split('\n').slice(1, -1).map(l => puzRow(l, cols)).filter(Boolean));
  if (list.length < DAILY_RATINGS.length) throw new Error('too few puzzles');
  lsSet(DAILY_SET_KEY, {day, list});
  return list;
}
function dailyLocal(day){   // no connection: a dated pick from the built-in puzzles, marked so it is not mistaken for the shared set
  const rnd = dayRandom(day), list = PUZ_LOCAL.map(p => [rnd(), p]).sort((a, b) => a[0] - b[0]).slice(0, 80).map(x => x[1]);
  return dailyChoose(list);
}
const dailyTime = r => (r.state === 'live' ? performance.now() - r.t0 : r.total || 0) + r.miss * DAILY_MISS;
function dailyShare(day, d){
  return 'Blunderland Daily Dozen ' + day + '\n' + xClock(d.ms) + ', ' + (d.miss ? xMany(d.miss, 'mistake') : 'no mistakes') + '\n' +
    [...d.marks].map(c => c === '1' ? '\u{1F7E9}' : '\u{1F7E5}').join('');
}

// ----- the modes -----
const XRUNS = {
  surv: {
    name:'Borrowed Time', mins:1, base:null, step:35, start:'Start run', skip:'Skip (costs 10 seconds)',
    quit:'Your score so far will be kept.',
    blurb:() => 'You start with one minute. Every solve adds 4 seconds, every fifth solve in a row adds a bonus, and every mistake takes 10. It gets harder until the clock wins. The clock always wins.',
    dur:() => SURV.start,
    solved(r){ r.combo = (r.combo || 0) + 1; r.top = Math.max(r.top || 0, r.combo); survAdd(r, SURV.solve + survBonus(r.combo)); },
    missed(r){ r.combo = 0; survAdd(r, -SURV.miss); },
    clock:(r, left) => mmss(left),
    bar:(r, left) => left / SURV.cap,
    note(r){
      const c = r.combo >= 2 ? 'Combo ' + r.combo : '';
      const g = r.gain && performance.now() - r.gainAt < 1200 ? (r.gain > 0 ? '+' : '\u2212') + Math.abs(r.gain / 1000) + ' s' : '';
      return [g, c].filter(Boolean).join(' \u00B7 ');
    },
    result(r, add){
      add('div', 'rrTitle', r.reason === 'time' ? 'Your loan has been called in' : 'Run ended');
      add('div', 'rrScore', String(r.score));
      add('div', 'rrLbl', r.score === 1 ? 'puzzle solved' : 'puzzles solved');
      add('div', 'rrLine', 'Survived ' + xClock(r.total) + ' \u00B7 Longest combo ' + (r.top || 0));
      add('div', 'rrLine', 'Mistakes: ' + r.miss);
      if (r.newBest) add('div', 'rrGood', 'New personal best!');
      else if (r.prevBest) add('div', 'rrLine', 'Your best: ' + r.prevBest);
    },
    best:() => { const b = runBestMap['surv|1|3']; return b ? 'Your best: ' + b : ''; }
  },

  daily: {
    name:'Daily Dozen', mins:0, step:0, own:true, start:'Start today\u2019s twelve', skip:'Skip (adds 15 seconds)',
    quit:'An unfinished run is not recorded. You can start today\u2019s twelve again.',
    blurb:() => dailyLog()[dayName(new Date())]
      ? 'You have done today\u2019s twelve. You can play them again, but only the first finish counts. New puzzles at midnight.'
      : 'Twelve puzzles, easy to nasty, the same ones for everybody today. The stopwatch counts up, and each mistake adds 15 seconds. Your first finish is the one that counts.',
    dur:() => Infinity,
    async prepare(r){
      r.day = dayName(new Date()); r.marks = '';
      let list;
      try { list = await dailyFetch(r.day); }
      catch (e) { console.warn('Daily puzzles unavailable:', e); list = dailyLocal(r.day); r.offline = true; }
      r.list = list;
    },
    solved(r){ r.marks += '1'; },
    missed(r){ r.marks += '0'; },
    clock:r => xClock(dailyTime(r)),
    bar:r => r.marks.length / r.list.length,
    note:r => Math.min(r.i, r.list.length) + ' of ' + r.list.length,
    ended(r){
      if (r.reason !== 'done') return;
      const log = dailyLog();
      r.today = {ms:Math.round(dailyTime(r)), miss:r.miss, marks:r.marks};
      r.first = !log[r.day];
      if (!r.first || r.offline) return;   // the built-in set is not the shared one, so it leaves today open
      log[r.day] = r.today;
      const keep = Object.keys(log).sort().slice(-DAILY_KEEP);
      lsSet(DAILY_KEY, Object.fromEntries(keep.map(k => [k, log[k]])));
      r.newBest = true;
    },
    result(r, add, box){
      if (!r.today){
        add('div', 'rrTitle', 'Run ended');
        add('div', 'rrLine', 'Not recorded. Today\u2019s twelve are still waiting, and they know you ran.');
        return;
      }
      add('div', 'rrTitle', r.miss ? 'Daily Dozen done' : 'A clean dozen!');
      add('div', 'rrScore', xClock(r.today.ms));
      add('div', 'rrLbl', r.miss ? 'including ' + xClock(r.miss * DAILY_MISS) + ' for ' + xMany(r.miss, 'mistake') : 'no mistakes');
      const row = add('div', 'xMarks', '');
      row.setAttribute('role', 'img'); row.setAttribute('aria-label', (r.today.marks.length - r.miss) + ' of ' + r.today.marks.length + ' solved');
      for (const c of r.today.marks){ const s = document.createElement('span'); s.className = c === '1' ? 'ok' : ''; row.appendChild(s); }
      if (r.offline){ add('div', 'rrLine', 'The puzzle database could not be reached, so these came from the built-in set and today\u2019s shared twelve are still open.'); return; }
      const official = dailyLog()[r.day] || r.today;
      if (r.first) add('div', 'rrGood', 'Recorded. ' + xMany(dailyStreak(), 'day') + ' in a row.');
      else add('div', 'rrLine', 'Your official time today: ' + xClock(official.ms));
      const b = xButton(box, 'Copy result', () => {
        (navigator.clipboard ? navigator.clipboard.writeText(dailyShare(r.day, official)) : Promise.reject()).then(() => { b.textContent = 'Copied'; }, () => toast('Your browser would not let the page copy.'));
      });
    },
    best(){
      const d = dailyLog()[dayName(new Date())], n = dailyStreak();
      return (d ? 'Today: ' + xClock(d.ms) + (d.miss ? ' with ' + xMany(d.miss, 'mistake') : ', no mistakes') + '. ' : '') + (n ? 'Streak: ' + xMany(n, 'day') + '.' : '');
    }
  },

  grave: {
    name:'Puzzle Graveyard', mins:0, step:0, own:true, hold:1800, start:'Start digging', skip:'Show me the move',
    quit:'Puzzles you already solved this visit stay solved.',
    blurb(){
      const all = graves().length, due = graveQueue().length;
      if (graveOnly && all) return due ? graveOnly.name + ' only: ' + xMany(due, 'puzzle') + ' to dig up. Pick Puzzle Graveyard again for all of them.' : 'No ' + graveOnly.name.toLowerCase() + ' puzzles left to dig up. Pick Puzzle Graveyard again for the rest.';
      if (!all) return 'Nobody is buried here yet. Puzzles you get wrong in any mode end up in this graveyard, and come back until you have beaten them on three separate visits.';
      if (!due) return 'All quiet. ' + xMany(all, 'puzzle') + ' resting, and the next one rises ' + graveNext() + '.';
      return xMany(due, 'puzzle') + ' you got wrong ' + (due === 1 ? 'wants' : 'want') + ' a rematch. No clock. Beat a puzzle on three separate visits and it stays dead.';
    },
    ready:() => graveQueue().length > 0,
    dur:() => Infinity,
    prepare(r){ r.list = graveQueue().slice(0, GRAVE_VISIT).map(g => g.p); r.total0 = r.list.length; r.dirty = new Set(); r.rest = 0; r.clean = 0; },
    solved(r){
      const id = puz.p.id, clean = !r.dirty.has(id);
      if (clean) r.clean++;
      if (graveVisit(id, clean)) r.rest++;
    },
    missed(r){ r.dirty.add(puz.p.id); r.list.push(puz.p); },   // back to the end of the queue until it is solved
    clock:r => (r.total0 - r.score) + ' left',
    bar:r => r.score / r.total0,
    note(r){
      const id = puz ? puz.p.id : '';
      if (r.noteId !== id){ const g = graves().find(x => x.p.id === id); r.noteId = id; r.noteText = g ? 'Beaten ' + (g.n || 0) + ' of ' + (GRAVE_WAIT.length + 1) : ''; }
      return r.noteText;
    },
    result(r, add){
      add('div', 'rrTitle', r.reason === 'done' ? 'The graveyard is quiet again' : 'You left the graveyard');
      add('div', 'rrScore', r.clean + '/' + r.total0);
      add('div', 'rrLbl', 'beaten first try');
      if (r.rest) add('div', 'rrGood', xMany(r.rest, 'puzzle') + ' laid to rest for good');
      if (r.dirty.size) add('div', 'rrLine', xMany(r.dirty.size, 'puzzle') + ' got you again, and will be back.');
    },
    best:() => { const n = graves().length; return n ? xMany(n, 'puzzle') + ' in your graveyard' : ''; }
  }
};

// ----- called by the run code in index.html -----
function xSolved(){
  if (!xOn(run)) return;
  XRUNS[run.kind].solved(run);
  if (run.kind !== 'grave' || !run.dirty.has(puz.p.id)) window.blProgress?.puzzle();   // the usual puzzle XP, under the same daily cap
}
function xMissed(){   // every kind of run
  if (puz) graveBury(puz.p);
  if (!run) return;
  if (puz) (run.lost = run.lost || []).push({p:puz.p, wrong:puz.wrong || []});   // shown at the end, to look at on the analysis board
  run.buried = (run.buried || 0) + 1;
  if (xOn(run)) XRUNS[run.kind].missed(run);
}
function xHud(left){   // after the usual timer panel has been drawn
  if (!xOn(run)) return;
  const X = XRUNS[run.kind], live = run.state === 'live';
  $('runTime').textContent = X.clock(run, left);
  $('runBarFill').parentNode.hidden = false;
  $('runBarFill').style.width = Math.max(0, Math.min(100, X.bar(run, left) * 100)) + '%';
  const note = $('xNote'), text = live ? X.note(run) : '';
  if (note.textContent !== text) note.textContent = text;
  note.classList.toggle('bad', run.gain < 0 && performance.now() - run.gainAt < 1200 || run.kind === 'tour' && run.stuck > performance.now());
}
const xStatus = left => [XRUNS[run.kind].clock(run, left), run.kind === 'surv' ? 'Score ' + run.score : '', XRUNS[run.kind].note(run)].filter(Boolean).join(' \u00B7 ');
const xIdleText = () => XRUNS[run.kind].name + (XRUNS[run.kind].ready && !XRUNS[run.kind].ready() ? '. Nothing to dig up right now.' : '. Press Start when you are ready.');
function xOverText(){ return run.reason === 'time' ? 'Out of time. Score ' + run.score + '.' : run.reason === 'done' ? XRUNS[run.kind].name + ' finished' + (run.kind === 'daily' ? ' in ' + xClock(dailyTime(run)) : '') + '.' : 'Run ended.'; }
function xRender(st){   // after the usual panel has been drawn
  const X = xIs(puzKind) ? XRUNS[puzKind] : null;
  if (st !== 'live') $('xNote').textContent = '';
  if (!X) return;
  $('runBlurb').textContent = X.blurb();
  $('runBest').textContent = X.best();
  $('skipBtn').textContent = X.skip;
  if (st === 'idle' || st === 'over'){
    const ready = !X.ready || X.ready();
    newBtn.disabled = !ready;
    newBtn.textContent = !ready ? 'Nothing to dig up' : st === 'over' ? (puzKind === 'grave' ? 'Keep digging' : 'Play again') : X.start;
  }
}
function xResult(add, box){   // returns true when it has drawn the whole card
  if (xOn(run)) XRUNS[run.kind].result(run, add, box);
  if (run.kind !== 'grave' && run.buried){
    add('div', 'rrLine', xMany(run.buried, 'missed puzzle') + ' buried in your Graveyard.');
    if (!run.battle) xButton(box, 'Dig up my mistakes', graveOpen);
  }
  return xOn(run);
}
