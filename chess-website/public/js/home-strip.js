// Home: the unfinished game, the Daily Dozen and the puzzle rating, above the tiles.
// A game saved in an earlier visit waits here (or on the Play page) instead of asking as soon as the site opens.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), html = document.documentElement;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const many = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

  let held = window.blHeld || null;   // the saved game nobody has answered for yet (set where the main script would ask)
  const drop = () => { held = null; };
  const hold = () => { const sv = held || !over && !window.blBots?.fighting() && (mode === 'cpu' || mode === 'two') && lsGet(SAVE_GAME, null); if (sv) held = sv; };   // another game cuts in: this one waits until later
  const discard = () => { drop(); lsDel(SAVE_GAME); };
  const resume = () => { const sv = held; if (!sv) return; drop(); resumeGame(sv); window.blGo('game'); };

  // ----- what is unfinished -----
  const side = c => c === 'w' ? 'White' : 'Black';
  const foe = (m, kind, level, who) => m === 'two' ? 'Two players' : kind === 'bot' ? 'You against ' + (window.blCast?.by(who)?.name || 'a bot') : 'You against ' + (kind && kind !== 'sf' ? ($('cpuKind').querySelector('option[value="' + kind + '"]')?.text || 'the computer').replace(/ \(.*/, '') : 'the computer' + (levelSel.options[level] ? ', ' + levelSel.options[level].text.replace(/ \(about.*/, '') : ''));
  const words = list => list.filter(Boolean).join(', ');
  function savedGame(sv) {
    const four = sv.alt === 'fourp', n = Math.ceil(sv.moves.length / (four ? 4 : 2)), left = sv.ck && sv.tc && sv.tc.min ? sv.ck[sv.human === 'b' ? 'b' : 'w'] : 0;
    return { title: foe(sv.mode, sv.alt ? '' : sv.kind, sv.level, sv.who), text: words([sv.alt ? ALT[sv.alt] : sv.vr && VARS[sv.vr.v], (four ? 'round ' : 'move ') + n, sv.mode === 'cpu' && !four && 'you are ' + side(sv.human), left > 0 && xClock(left) + ' left']) };
  }
  function unfinished() {
    if (mode === 'li' && !over) return { title: 'Your Lichess game', text: 'someone is waiting for you', go: () => window.blGo('game') };
    const net = mode === 'net', two = mode === 'two';
    if (alt.on ? !alt.st.over && !alt.replay && (alt.net ? alt.live : alt.notes.length) : !over && !window.blBots?.fighting() && (mode === 'cpu' || two ? log.length : net && netReady)) {
      const n = alt.on ? alt.notes.length : log.length, four = alt.on && alt.kind === 'fourp';
      return { title: net ? 'Your online game' : foe(mode, alt.on ? '' : $('cpuKind').value, levelSel.value, bot.who), text: words([alt.on ? ALT[alt.kind] : VAR !== 'std' && VARS[VAR], (four ? 'round ' : 'move ') + Math.max(1, Math.ceil(n / (four ? 4 : 2))), net ? 'someone is waiting for you' : !two && !four && 'you are ' + side(alt.on ? alt.human : human)]), go: () => window.blGo('game') };
    }
    if (mode === 'puz' && runBusyState()) return { title: 'Your puzzle run', text: 'The clock did not stop for you', go: () => window.blGo('puzzle') };
    if (held) return { ...savedGame(held), go: resume, discard: () => { discard(); draw(); window.blPlay?.draw(); } };
    return null;
  }

  // A new game would be saved over the old one, so reaching an empty board asks first, as the site always did
  function ask() {
    if (!held || window.blBots?.fight || window.blOnTime?.on() || mode !== 'cpu' && mode !== 'two' || !cfmDlg.hidden || ['blhome', 'blpage', 'bltrain', 'blsettings', 'bllookup'].some(c => html.classList.contains(c))) return;
    const sv = held; drop(); offerResume(sv);
  }
  const fresh = newGame;
  newGame = function () {
    const r = fresh.apply(this, arguments);
    if (held) { lsSet(SAVE_GAME, held); setTimeout(ask, 0); }   // newGame forgets the saved game, but this one has not been answered for
    return r;
  };
  const arrange = window.blArrange; window.blArrange = function () { const r = arrange?.apply(this, arguments); if (held) setTimeout(ask, 0); return r; };

  // ----- the strip -----
  const strip = el('div'); strip.id = 'hsStrip';
  document.querySelector('#blMain .blGrid').before(strip);
  function card(cls, small, big, text, ...acts) {
    const c = el('div', 'hsCard ' + cls), t = el('div', 'hsText'); t.append(el('small', '', small), el('b', '', big), el('span', '', text)); c.append(t);
    if (acts.length) { const a = el('div', 'hsActs'); a.append(...acts); c.append(a); }
    return c;
  }
  function draw() {
    strip.hidden = !S.homeStrip; if (!S.homeStrip) return;
    const u = unfinished(), drill = TR.parked, last = window.blPlay?.last();
    const first = !u && !drill && !last && !acctName() && !trSave.rules && !puzStats.attempts && !(lsGet(GAMES_KEY, []) || []).length;   // never been here
    const main = first ? card('hsMain hsNew', 'First time here?', 'Do you know how the pieces move?', 'Yes means a game against Rocco, an easy bot',
        btn('', 'No, teach me', () => window.blGo('rules')), btn('primary', 'Yes, start a game', () => window.blPlay.start({ ...window.blPlay.now(), who: 'cpu', kind: 'bot', power: 'rocco', tc: '0|0' })))
      : u ? card('hsMain', 'Unfinished business', u.title, u.text, ...(u.discard ? [btn('hsQuiet', 'Discard', u.discard)] : []), btn('primary', 'Continue', u.go))
      : drill ? card('hsMain', 'Unfinished drill', drill.name, 'It kept your place', btn('primary', 'Continue', () => { window.blGo('drill'); trResume(); }))
      : last ? card('hsMain', 'Same as last time', last.title, last.text, btn('hsQuiet', 'Change', () => window.blGo('play')), btn('primary', 'Play again', () => window.blPlay.start(last.set)))
      : card('hsMain', 'Nothing unfinished', 'A clean slate', 'It will not last', ...(trSave.rules || puzStats.attempts ? [] : [btn('hsQuiet', 'Learn the rules', () => window.blGo('rules'))]), btn('primary', 'Play', () => window.blGo('play')));
    const day = dailyLog()[dayName(new Date())], n = dailyStreak(), p = puzStats;
    strip.replaceChildren(main,
      card('', 'Daily Dozen', day ? 'Done in ' + xClock(day.ms) : 'Not played today', day ? many(n, 'day') + ' in a row' : n ? many(n, 'day') + ' in a row, ending tonight' : 'Twelve puzzles, same for everyone', btn('', day ? 'Again' : 'Play', () => window.blPuzzlePage.openPuzzles('daily'))),
      card('', 'Puzzle rating', p.attempts ? String(p.rating) : 'No rating yet', !p.attempts ? 'Solve one and find out' : p.streak ? many(p.streak, 'solve') + ' in a row' : 'Streak: zero. Ouch.', btn('', 'Solve', () => window.blPuzzlePage.openPuzzles('classic'))));
  }
  const showHome = window.blShow; window.blShow = on => { if (on) draw(); showHome(on); };
  const apply = applySettings; applySettings = function () { apply.apply(this, arguments); draw(); };
  { const t = $('blTrain').lastElementChild, r = [...t.children].find(b => b.textContent.includes('Learn the rules')); if (r) t.prepend(r); }   // on Train, beginners start at the top. Moved here, because js/core/mini-boards.js counts the cards
  window.blHomeStrip = { draw, unfinished, hold, drop, discard, card, btn };
  draw();
})();
