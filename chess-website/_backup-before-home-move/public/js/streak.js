// The daily streak on the main site: a little flame with a number, in the top menu and on Home, and what keeps it burning.
// It is lit once today counts. The days are in js/streak-core.js. The switch is S.streak.
(() => {
  'use strict';
  const C = window.StreakCore;
  const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.6 2c.6 3.6-1 5.3-2.7 7.2C8 11.3 6 13.2 6 16a6 6 0 0 0 12 0c0-2.3-1-4.2-2.2-5.6-.3 1.5-1 2.4-2 2.9.9-4-.1-8.3-1.2-11.3z"/><path class="in" d="M12 21a3 3 0 0 1-3-3c0-1.8 1.6-2.7 2.4-4.5 1.9 1 3.6 2.6 3.6 4.5a3 3 0 0 1-3 3z"/></svg>';
  function flame() {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'stFlame';
    b.innerHTML = FLAME + '<b></b>'; b.onclick = () => toast(about(), { ms: 6000 });
    return b;
  }
  const flames = [flame(), flame()];
  document.getElementById('blTop').querySelector('span[style]').after(flames[0]);
  document.querySelector('#home .brand').after(flames[1]);

  // the flame beside a friend's name, or '' when it is out
  window.blFlame = f => {
    const s = C.friend(f); if (!s.n) return '';
    const e = document.createElement('span'); e.className = 'stFriend' + (s.done ? ' lit' : ''); e.innerHTML = FLAME + '<b></b>'; e.lastChild.textContent = s.n;
    e.title = 'Daily streak: ' + days(s.n) + (s.done ? ', today is done' : ', nothing yet today'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', e.title);
    return e;
  };

  const days = n => n + ' day' + (n === 1 ? '' : 's');
  function about() {   // only when the flame is pressed
    const s = C.state();
    return 'Daily streak: ' + days(s.n) + (s.best > s.n ? ' (best ' + s.best + ')' : '') + '. ' + (s.done ? 'Today is done.' :
      'Today still needs one finished game, three solved puzzles' + (s.puz ? ' (' + s.puz + ' so far)' : '') + ' or one training drill.') + ' Weekends can\u2019t break it.';
  }
  function draw() {
    const s = C.state(), label = 'Daily streak: ' + days(s.n) + (s.done ? ', today is done' : ', today is still open');
    for (const b of flames) { b.hidden = !S.streak; b.classList.toggle('lit', s.done); b.lastChild.textContent = s.n; b.title = label; b.setAttribute('aria-label', label); }
  }

  // ----- what counts -----
  const hit = () => { C.hit(); draw(); };
  const ended = onGameEnd;   // computer, online, one screen, Lichess: ten moves each, or a checkmate
  onGameEnd = function () { const real = log.length >= C.PLIES || !!log.length && /#/.test(log[log.length - 1].san), r = ended.apply(this, arguments); if (real) hit(); return r; };
  const kept = altKeep;   // checkers and 4-player chess
  altKeep = function () { const was = alt.kept, r = kept.apply(this, arguments); if (!was && alt.kept && alt.notes.length >= C.PLIES) hit(); return r; };
  const solved = puzLog;   // called for every solve and miss, in every mode
  puzLog = function (p, ok) { const r = solved.apply(this, arguments); if (ok && p) { C.puzzle(); draw(); } return r; };
  const opening = trOpnFinish;   // an opening line played to the end
  trOpnFinish = function () { const was = !TR.O || TR.O.done, r = opening.apply(this, arguments); if (!was) hit(); return r; };
  const endgame = trEndCheck;   // an endgame solved
  trEndCheck = function () { const was = !TR.E || TR.E.done, r = endgame.apply(this, arguments); if (!was && TR.E.done && TR.E.res.ok) hit(); return r; };
  const timed = trFinish;   // a timed drill with ten right answers
  trFinish = function () { const run = TR.run, was = !run || run.state === 'done', r = timed.apply(this, arguments); if (!was && run.score >= 10) hit(); return r; };
  const memory = trMemCheck;   // a position rebuilt, at least half right
  trMemCheck = function () { const M = TR.mem, was = !M || M.state !== 'build', r = memory.apply(this, arguments); if (!was && M.res.acc >= 50) hit(); return r; };

  const apply = applySettings; applySettings = function () { apply.apply(this, arguments); draw(); };
  let seen = C.today(); setInterval(() => { if (C.today() !== seen) { seen = C.today(); draw(); } }, 5000);   // midnight can pass while the page is open
  addEventListener('storage', e => { if (e.key === C.KEY) draw(); });   // another tab
  addEventListener('pageshow', e => { if (e.persisted) draw(); });   // back from FPS Chess
  draw();
})();
