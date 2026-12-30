// Keys for the whole site, and the list of them on "?". Older keys live elsewhere and keep working: Z and F (index.html), arrows
// (index.html, lookback.js), typed moves and the board cursor (keyboard.js), answers in the timed drills (index.html).
// To add one: a line in GROUPS. The first group whose when() is true belongs to the screen, and its keys work there.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const html = document.documentElement, OFF = 'blunderland.keysoff';
  let off = false; try { off = localStorage.getItem(OFF) === '1'; } catch (e) {}
  const press = b => { if (typeof b === 'string') b = $(b); if (!b || b.disabled || b.hidden) return false; b.click(); return true; };
  const live = () => !!run && ['prep', 'count', 'live'].includes(run.state);
  const finished = () => alt.on ? !!alt.st.over : over;
  const endOn = () => TR.view === 'end' && !!TR.E, opnOn = () => TR.view === 'opn' && !!TR.O;
  const train = {   // what the main button of the drill on screen does
    next() {
      if (TR.view === 'menu') return trStart();
      if (TR.view === 'result') return trTimedStart();
      if (TR.view === 'mem') return TR.mem.state === 'look' ? trMemBuild() : TR.mem.state === 'build' ? trMemCheck() : trMemNew();
      if (endOn()) return TR.E.done ? trEndNext() : false;
      if (opnOn()) return TR.O.done ? trOpnNextLine() : false;
      return false;
    },
    again: () => endOn() ? trEndStart(TR.E.pos.id) : opnOn() ? trOpnStart(true) : false,
    hint() {
      if (opnOn()) return !TR.O.done && trOpnShow();
      if (!endOn() || TR.E.done) return false;
      TR.E.hint = !TR.E.hint; TR.rev++; trainPanel();
      if (TR.E.hint && matchMedia('(max-width:960px)').matches) toast(TR.E.pos.hint, { ms: 6000 });
    }
  };

  // [keys, words, action]. No action: the key is handled somewhere else and is only listed. `enter`: the Enter key does it too, when that is safe.
  const GROUPS = [
    { name: 'Puzzles', when: () => mode === 'puz' && puzKind === 'classic', enter: () => !!puz && puz.done, keys: [
      ['N', 'Next puzzle', () => press('newBtn')], ['H', 'Hint', () => press('hintBtn')], ['S', 'Show the solution', () => press('solveBtn')],
      ['A', 'Analyze it, once finished', () => press('puzAna')], ['L', 'All puzzle modes', () => window.blGo('puzzles')]] },
    { name: 'Puzzle runs', when: () => mode === 'puz', enter: () => !live(), keys: [
      ['N', 'Start, or play again', () => !live() && press('newBtn')], ['S', 'Skip (it costs you)', () => live() && press('skipBtn')], ['L', 'All puzzle modes', () => live() ? false : window.blGo('puzzles')]] },
    { name: 'Train', when: () => mode === 'train', enter: () => true, keys: [
      ['N', 'Start, or next', train.next], ['R', 'Try again from the start', train.again], ['H', 'Show the idea, or the book move', train.hint],
      ['E', 'Engine move, in endgames', () => endOn() ? trEndHint() : false], ['U', 'Take back, in endgames', () => endOn() ? trEndTakeback() : false],
      ['L', 'Back to the list', () => TR.game === 'end' || TR.game === 'opn' ? trToList() : window.blGo('train')],
      ['A\u2013H 1\u20138', 'Name the square'], ['L D', 'Light or dark, in Square color']] },
    { name: 'Playing', when: () => playMode(), enter: finished, keys: [
      ['N', 'New game, or rematch', () => mode === 'net' && !finished() ? false : press('newBtn')], ['U', 'Take back your move', () => mode !== 'net' && press('undoBtn')],
      ['A', 'Analyze, once the game is over', () => finished() && !alt.on && press('anaBtn')],
      ['C', 'Chat with your opponent', () => { if (mode !== 'net' || $('chatBox').hidden) return false; if (!$('chatIn').offsetParent) setFocus(false); setDrawer(true); $('chatIn').focus(); }],
      ['\u2190 \u2192', 'Look back through the moves'], ['\u2191 \u2193', 'First and latest position']] },
    { name: 'Analysis', when: () => mode === 'ana' && !!AN, keys: [
      ['E', 'Engine on or off', () => press('engToggle')], ['I', 'Import or export', () => press('impBtn')],
      ['N', 'Next mistake, in practice', () => AN.retry ? retryNext() : false], ['S', 'Show the answer, in practice', () => AN.retry ? retrySolution() : false],
      ['B', 'Back to puzzles', () => AN.puzzle ? press('puzBack') : false], ['\u2190 \u2192', 'One move back or forward'], ['\u2191 \u2193', 'Start and end']] },
    { name: 'Everywhere', keys: [
      ['?', 'This list', () => list(true)], ['F', 'Flip the board'], ['Z', 'Focus mode'], ['M', 'Sound on or off', mute], ['Esc', 'Close, or cancel'],
      ['Tab', 'Reach the board, then arrows and Enter, or type a move'] ] },
    { name: 'Go to', shift: true, keys: [
      ['Shift P', 'Play', () => window.blGo('play')], ['Shift V', 'Variants', () => window.blGo('variants')], ['Shift U', 'Puzzles', () => window.blGo('puzzles')], ['Shift T', 'Train', () => window.blGo('train')],
      ['Shift E', 'Endgames', () => window.blGo('endgames')], ['Shift O', 'Openings', () => window.blGo('openings')], ['Shift A', 'Analysis', () => window.blGo('analysis')], ['Shift S', 'Settings', () => openSettings()]] }
  ];
  let loud = 70;
  function mute() {
    if (S.volume) { loud = S.volume; S.volume = 0; } else S.volume = loud;
    applySettings(); toast(S.volume ? 'Sound on.' : 'Sound off. Press M to bring it back.', { ms: 1800 });
  }

  // ----- the list -----
  const dlg = el('div', 'modal'), box = el('div', 'box'), cols = el('div', 'keyCols'), head = el('div', 'setHead'), shut = el('button', 'primary', 'Close'), sw = el('label'), check = el('input');
  dlg.id = 'keyDlg'; dlg.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Keyboard keys'); shut.type = 'button';
  const title = el('h2', '', 'Keys'), help = el('div', 'keyHelp'), note = el('p', '', 'The keys below never fire while you type. If you reached the board with Tab, letters on it type a move instead.'), fine = matchMedia('(any-pointer:fine)').matches; head.append(title, shut); check.type = 'checkbox'; check.checked = !off; sw.append(check, 'Use the single-letter keys on this device');
  box.append(head, help, note, cols, sw); dlg.append(box); document.body.append(dlg);
  // The ? button is where a lost player looks, so there the way around the site comes first. The ? key shows the keys alone.
  const HELP = [['Learn how the pieces move', 'Fifteen tiny lessons', () => window.blGo('rules')], ['Play a game', 'Bots, strangers, or a friend with a code', () => window.blGo('play')],
    ['Get better', 'Openings, endgames and a plan for the week', () => window.blGo('train')], ['See where a game went wrong', 'Press Analyze when it ends, or bring one in', () => window.blGo('analysis')],
    ['Change how it looks', 'Themes, pieces, board, sounds', () => $('setBtn').click()], ['Keep your progress', 'An account saves it on every device', () => matchMedia('(max-width:960px)').matches ? $('acctBtn').click() : window.blGo('profile')]];
  for (const [big, small, fn] of HELP) { const b = el('button'); b.type = 'button'; b.append(el('b', '', big), el('span', '', small)); b.onclick = () => { from = null; list(false); fn(); }; help.append(b); }
  let from = null;
  function list(on, guide) {
    if (on === !dlg.hidden) return;
    if (on) {
      title.textContent = guide ? 'Where to go' : 'Keys'; box.setAttribute('aria-label', guide ? 'Help' : 'Keyboard keys'); help.hidden = !guide; note.hidden = cols.hidden = sw.hidden = !!guide && !fine;   // a phone has no keys to list
      const here = GROUPS.find(g => g.when && g.when()), order = here && !covered() ? [here, ...GROUPS.filter(g => g !== here)] : GROUPS;
      cols.replaceChildren(...order.map(g => {
        const d = el('section', 'keyGrp'), h = el('h3', '', g.name); if (g === here && !covered()) h.append(el('small', '', 'you are here')); d.append(h);
        for (const [k, words] of g.keys) { const r = el('div', 'keyRow'), ks = el('span'); for (const x of k.split(' ')) ks.append(el('kbd', '', x)); r.append(el('span', '', words), ks); d.append(r); }
        return d;
      }));
      from = document.activeElement;
    }
    dlg.hidden = !on;
    if (on) shut.focus(); else if (from && from.isConnected) from.focus({ preventScroll: true });
  }
  shut.onclick = () => list(false); dlg.onclick = e => { if (e.target === dlg) list(false); };
  check.onchange = () => { off = !check.checked; try { localStorage.setItem(OFF, off ? '1' : '0'); } catch (e) {} };
  window.blKeys = guide => list(true, guide);

  // ----- listening -----
  const covered = () => ['blhome', 'blpage', 'bltrain'].some(c => html.classList.contains(c));
  const blocked = () => ['blsettings', 'bllookup'].some(c => html.classList.contains(c)) || !settingsEl.hidden || !promoEl.hidden || !!document.querySelector('.modal:not([hidden]):not(.blInline)') || !$('stealthOverlay').hidden;
  const typing = t => !!(t && t.closest && t.closest('input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea,select,[contenteditable="true"]'));
  addEventListener('keydown', e => {
    if (dlg.hidden || e.key !== 'Escape' && e.key !== '?') return;
    e.preventDefault(); e.stopImmediatePropagation(); list(false);
  }, true);
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (e.key === '?') { if (!blocked()) { e.preventDefault(); list(true); } return; }
    if (off) return;
    const over2 = $('goDlg'), after = !over2.hidden && !e.shiftKey && { N: 'goRematch', A: 'goAnalyze' }[e.key.toUpperCase()];   // the game is over and its card is showing
    if (after) { e.preventDefault(); const b = $(after); press(b.hidden && after === 'goRematch' ? 'goNew' : b); return; }
    if (blocked()) return;
    if (mode === 'train' && TR.run && !covered() && TR.view === 'run') return;   // a timed drill: every key there is an answer
    const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    const here = covered() ? null : GROUPS.find(g => g.when && g.when());
    let hit;
    if (k === 'Enter') { if (here && here.enter && here.enter() && !e.target.closest('button,a,summary,label')) hit = here.keys.find(x => x[0] === 'N'); }
    else if (e.shiftKey) hit = GROUPS.find(g => g.shift).keys.find(x => x[0] === 'Shift ' + k);
    else hit = [...(here ? here.keys : []), ...GROUPS.find(g => g.name === 'Everywhere').keys].find(x => x[2] && x[0] === k);
    if (hit && hit[2] && hit[2]() !== false) e.preventDefault();
  });

  // ----- where people find out -----
  if (matchMedia('(any-pointer:fine)').matches) for (const [id, k] of [['hintBtn', 'H'], ['solveBtn', 'S'], ['skipBtn', 'S'], ['newBtn', 'N'], ['undoBtn', 'U'], ['flipBtn', 'F'], ['anaBtn', 'A'], ['engToggle', 'E'], ['impBtn', 'I']]) if (!$(id).title) $(id).title = 'Key: ' + k;
  const q = el('button', '', '?'); q.type = 'button'; q.id = 'blKeysBtn'; q.title = 'Help and keyboard keys'; q.setAttribute('aria-label', 'Help and keyboard keys'); q.onclick = () => list(true, true); $('blTop').append(q);
})();
