// A puzzle race: everybody in the tournament gets the same puzzles in the same minutes. It is played on the big board, with the clock
// panel of the other puzzle runs (XRUNS in js/puzzle-extra.js): this adds one more kind, 'tour', that only starts from a tournament.
// accounts/tournaments.js hands out the puzzles at the start and gets the marks ('1101...') every few seconds.
window.blRaceTour = (() => {
  'use strict';
  const EVERY = 8000, MISS = 10000, many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
  let R = null, asking = '';   // R: the race of this page. { id, list, marks, last, done, began, ends (this device's clock), sent, at }
  let opt = null;              // from js/tournaments.js: api(path, method, data), take(t), table(id), visit(id)
  const ok = m => m.split('1').length - 1, busy = () => !!run && run.kind === 'tour' && runBusyState();
  const place = () => { const t = R && opt.table(R.id), i = t ? t.table.findIndex(p => p.you) : -1; return i < 0 || !t.table[i].n && !t.table[i].solved ? '' : t.table.filter(p => !p.gone).length < 2 ? '' : 'Place ' + t.table[i].place + ' of ' + t.table.filter(p => !p.gone).length; };

  XRUNS.tour = {
    name: 'Puzzle race', mins: 0, step: 0, own: true, hold: MISS, start: 'Back to the tournament', skip: 'Skip (costs 10 seconds)',
    quit: 'Your score stays, but there is no way back in.',
    blurb: () => 'Get ready. Same puzzles for everybody, and a mistake costs ten seconds.', best: () => '',
    dur: () => R ? Math.max(1, R.ends - Date.now()) : 1,
    prepare(r) { r.list = R.list.slice(R.marks.length); r.score = ok(R.marks); r.miss = R.marks.length - r.score; r.race = null; },
    solved() { mark('1'); }, missed(r) { r.stuck = performance.now() + MISS + 150; mark('0'); },
    clock: (r, left) => mmss(left), bar: (r, left) => left / Math.max(1, R ? R.ends - R.began : 1),
    note(r) { const s = Math.ceil(((r.stuck || 0) - performance.now()) / 1000); return s > 0 && puz && puz.busy ? 'Wrong. Next one in ' + s : place(); },
    ended(r) { if (R && !R.done && r.reason !== 'time') { R.done = r.reason === 'quit' || r.reason === 'done'; } send(true); if (r.reason !== 'quit') { try { Snd.go(); } catch (e) {} } },
    result(r, add, box) {
      add('div', 'rrTitle', r.reason === 'time' ? 'Pencils down!' : r.reason === 'done' ? 'You solved the whole pile' : 'You walked out');
      add('div', 'rrScore', String(r.score)); add('div', 'rrLbl', r.score === 1 ? 'puzzle solved' : 'puzzles solved'); if (r.miss) add('div', 'rrLine', many(r.miss, 'mistake'));
      add('div', 'rrLine', 'The table settles once everybody is done.'); xButton(box, 'See the table', back);
    }
  };
  RUN_KINDS.tour = { name: 'Puzzle race', mins: 0, base: null, step: 0, blurb: '' };
  const back = () => { if (R) opt.visit(R.id); else window.blGo('tournaments'); };
  function mark(c) { if (!R) return; R.marks += c; if (c === '1') R.last = Math.max(0, Date.now() - R.began); send(); }

  // ----- telling the server. Each message has the whole story, so one that gets lost does no harm -----
  const story = () => ({ marks: R.marks, last: Math.round(R.last), done: R.done }), sign = () => R.marks + R.done;
  async function send(now) {
    if (!R || R.sending || sign() === R.sent || !now && Date.now() - R.at < EVERY) return;
    const r = R, s = sign(); r.sending = true; r.at = Date.now();
    try { const t = await opt.api('/' + r.id + '/solve', 'POST', story()); r.sent = s; opt.take(t); }
    catch (e) { if (e.status && e.status < 500) r.sent = s; }   // the race is over, or the server does not believe it
    finally { r.sending = false; if (r === R && r.done && sign() !== r.sent) setTimeout(send, 1000, true); }
  }
  setInterval(() => { if (R) { send(R.ends < Date.now() && Date.now() - R.at > 2000); if (Date.now() > R.ends + 20000 && !busy()) R = null; } }, 1000);
  addEventListener('pagehide', () => { if (R && sign() !== R.sent) try { navigator.sendBeacon('/api/tournaments/' + R.id + '/solve', new Blob([JSON.stringify(story())], { type: 'application/json' })); } catch (e) {} });

  // ----- starting -----
  const free = () => !window.blLock.on() && (!inProgress() || mode === 'cpu' || mode === 'two');
  // t: the tournament. Gets the puzzles, waits for the common start, and opens the board. Pressing it later just means less time
  async function play(t) {
    if (asking || busy()) return busy() && window.blGo('puzzle');
    if (window.blLock.on()) return window.blLock.say();
    if (!free()) return toast(mode === 'net' ? 'Finish your online game first.' : 'Finish your puzzle run first.');
    asking = t.id;
    try {
      if (!R || R.id !== t.id) {
        const sent = Date.now(), p = await opt.api('/' + t.id + '/puzzles'), off = p.now - (sent + Date.now()) / 2, list = p.list.map(validRace).filter(Boolean);
        if (p.done) return toast('You already stopped. The table remembers.'); if (list.length !== p.list.length) throw new Error('puzzles');
        R = { id: t.id, list, marks: p.marks, last: p.last, done: false, began: p.began - off, ends: p.ends - off, sent: p.marks + false, at: 0 };
      }
      if (R.done || R.marks.length >= R.list.length || R.ends - Date.now() < 1000) return;
      const wait = R.began - Date.now() - 2300; if (wait > 0) await new Promise(r => setTimeout(r, wait));   // the countdown itself takes a bit over two seconds
      const now = opt.table(t.id); if (!R || !free() || !now || now.status !== 'on') return;
      window.blHomeStrip.hold(); puzKind = 'tour'; entering = true; try { modeSel.value = 'puz'; newGame(); } finally { entering = false; }
      window.blGo('puzzle'); closeDrawer(); syncModeUI(); await runStart(null, { kind: 'tour', mins: 0, strikes: 3, mate: 1 }); syncModeUI();
    } catch (e) { toast(e.status ? e.message : 'The puzzles did not arrive. Try again.', { ms: 5000 }); }
    finally { asking = ''; }
  }
  const validRace = p => { const q = validPuzzle(p); if (q) q.themes = p.themes; return q; };

  // ----- this kind is not in the list of modes, so the page must never stay on it -----
  let entering = false;
  const enter = puzEnter; puzEnter = function () { if (puzKind === 'tour' && !entering) puzKind = kindSel.value; return enter.apply(this, arguments); };
  const press = runButton; runButton = function () { return puzKind === 'tour' && !runBusyState() ? back() : press.apply(this, arguments); };
  const go = runGo; runGo = function () { const r = go.apply(this, arguments); if (run && run.kind === 'tour' && R) { run.dur = R.ends - Date.now(); if (run.state === 'live') runTick(); } return r; };
  const draw = xRender; xRender = function (st) { draw.apply(this, arguments); if (puzKind === 'tour' && (st === 'idle' || st === 'over')) { newBtn.textContent = XRUNS.tour.start; newBtn.disabled = false; } };

  return {
    with(o) { opt = o; }, play, playing: id => busy() && !!R && R.id === id, waiting: id => asking === id, stopped: id => !!R && R.id === id && (R.done || R.marks.length >= R.list.length),
    // the creator ended it, or this player was thrown out
    news(t) { if (R && R.id === t.id && (t.status !== 'on' || !t.joined) && busy()) runEnd('time'); }
  };
})();
