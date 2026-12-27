// Race your best run: in Puzzle Rush, Checkmate Armageddon and Borrowed Time a small marker shows where your record run was at this
// second. blRace is also used by Knight paths (js/modes.js). The switch is S.raceBest.
//   'chessfile.modes'  what the smaller modes remember, synced with the account. Here: race: {<score key>: {s: score, t: [tenths of a second, one per point]}}
// Runs were not recorded before this, so the first run of a kind is simply saved as the one to beat.
(() => {
  'use strict';
  const KEY = 'chessfile.modes', LONGEST = 300;
  const all = () => { const v = lsGet(KEY, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };   // read fresh each time, because signing in can replace it
  const part = name => { const v = all()[name]; return v && typeof v === 'object' ? v : {}; };
  const keep = (name, v) => lsSet(KEY, { ...all(), [name]: { ...part(name), ...v } });
  const el = (tag, cls) => { const x = document.createElement(tag); x.className = cls; return x; };

  // one race: the marks of this run against the saved one
  function start(key) {
    const b = part('race')[key], best = b && Number.isInteger(b.s) && Array.isArray(b.t) && b.t.length === b.s ? b : null;
    return {
      best, t: [],
      point(ms) { this.t.push(Math.round(ms / 100)); },
      then(ms) { let n = 0; if (best) while (n < best.t.length && best.t[n] * 100 <= ms) n++; return n; },   // the record's score at that moment
      done() { const s = this.t.length; if (s && s <= LONGEST && (!best || s > best.s || s === best.s && this.t[s - 1] < best.t[s - 1])) keep('race', { [key]: { s, t: this.t } }); }
    };
  }
  function track() {   // the line with the two marks
    const root = el('div', 'raceBox'), line = el('div', 'raceLine'), me = el('i', 'raceMe'), it = el('i', 'raceIt'), words = el('small', '');
    line.setAttribute('aria-hidden', 'true'); line.append(me, it); root.append(line, words); root.hidden = true;
    return { root, show(race, ms) {
      const on = !!race && !!race.best && S.raceBest; root.hidden = !on; if (!on) return;
      const mine = race.t.length, then = race.then(ms), d = mine - then, top = Math.max(race.best.s, mine, 1);
      me.style.width = 100 * mine / top + '%'; it.style.left = 100 * then / top + '%'; root.classList.toggle('behind', d < 0);
      const text = (d ? Math.abs(d) + (d > 0 ? ' ahead of' : ' behind') : 'Level with') + ' your best run (' + race.best.s + ')';
      if (words.textContent !== text) words.textContent = text;
    } };
  }
  window.blRace = { start, track, part, keep };

  // ----- the puzzle runs (js/core/puzzle-runs.js) -----
  const T = track(); $('runHud').append(T.root);
  const raced = r => !!r && !r.battle && (!xOn(r) || r.kind === 'surv');
  const go = runGo; runGo = function () { const r = go.apply(this, arguments); if (run) run.race = raced(run) ? start(runKey(runBoard(run.kind, run.mins, run.mate), run.mins, run.max)) : null; runHud(); return r; };
  const solved = runSolved; runSolved = function () { if (run.race) run.race.point(performance.now() - run.t0); return solved.apply(this, arguments); };
  const end = runEnd; runEnd = function () { const r = run, live = !!r && r.state === 'live', x = end.apply(this, arguments); if (live && r.race) r.race.done(); return x; };
  const hud = runHud; runHud = function () { const x = hud.apply(this, arguments); T.show(run && run.state === 'live' ? run.race : null, run && run.t0 ? performance.now() - run.t0 : 0); return x; };
})();
