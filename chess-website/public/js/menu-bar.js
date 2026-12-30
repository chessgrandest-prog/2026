// Phones: Play, Puzzles, Train, Analysis and More at the bottom of every page. The game panel sits on top of it.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), html = document.documentElement;
  const bar = document.createElement('nav'), sheet = document.createElement('div'); bar.id = 'mBar'; bar.setAttribute('aria-label', 'Menu'); sheet.id = 'mMore'; sheet.hidden = true;
  const box = document.createElement('div'); box.className = 'mmBox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'More'); sheet.append(box);
  const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  function add(to, icon, text, fn) {
    const b = document.createElement('button'), i = document.createElement('i'), s = document.createElement('span'); b.type = 'button'; i.setAttribute('aria-hidden', 'true');
    icon.startsWith('<') ? i.innerHTML = icon : i.textContent = icon; s.textContent = text; b.append(i, s); b.onclick = fn; to.append(b); return b;
  }
  const onBoard = () => !['blhome', 'blpage', 'bltrain', 'blsettings', 'bllookup'].some(c => html.classList.contains(c));
  let away = false;   // read before settings and lookup close themselves for this click
  addEventListener('click', () => { away = !onBoard(); }, true);
  // the tab of a running game leads back to it. Pressed again on the board, it opens the page.
  const TABS = {
    play: add(bar, '\u265E', 'Play', () => go(away && PLAY_MODES.includes(mode) && inProgress() ? 'game' : 'play')),
    puzzles: add(bar, '\u265B', 'Puzzles', () => go(away && mode === 'puz' && runBusyState() ? 'puzzle' : 'puzzles')),
    train: add(bar, '\u265D', 'Train', () => go('train')),
    analysis: add(bar, '\u265F\uFE0E', 'Analysis', () => go('analysis')),
    more: add(bar, DOTS, 'More', () => toggle(sheet.hidden))
  };
  for (const k of ['play', 'puzzles', 'train', 'analysis']) TABS[k].dataset.leave = '';   // settings-page.js and lookup.js close themselves for these
  function go(page) { toggle(false); closeDrawer(); window.blGo(page); }

  const click = id => () => { toggle(false); $(id).click(); };
  const items = [['\u2302', 'Home', () => go(''), 1], ['\u265C', 'Variants', () => go('variants'), 1], ['\u265A', 'Blunderground', () => { location.href = 'fps.html'; }], ['\u265F\uFE0E', 'Friends', click('frBtn')], ['\u2656', 'Tournaments', () => go('tournaments'), 1], ['\u2116', 'Your games', click('statsBtn')], ['\u2655', 'Leaderboards', () => { toggle(false); window.blBoardsOpen(); }],
    ['\u2315', 'Player lookup', click('luBtn')], ['\u270E\uFE0E', 'Board editor', () => go('editor'), 1], ['\u2654', 'Account', click('acctBtn')], ['\u2699\uFE0E', 'Settings', click('setBtn')], ['?', 'Help', () => { toggle(false); window.blKeys(true); }]].map(([i, t, fn, leave]) => { const b = add(box, i, t, fn); if (leave) b.dataset.leave = ''; return b; });
  function toggle(open) {
    if (open === !sheet.hidden) return;
    items[3].hidden = $('frBtn').hidden; items[9].lastChild.textContent = acctName() ? 'Account' : 'Sign in';
    sheet.hidden = !open; TABS.more.setAttribute('aria-expanded', open); paint();
    if (open) items[0].focus({ preventScroll: true }); else if (sheet.contains(document.activeElement)) TABS.more.focus({ preventScroll: true });
  }
  TABS.more.setAttribute('aria-expanded', 'false');
  sheet.onclick = e => { if (e.target === sheet) toggle(false); };
  addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) { e.preventDefault(); e.stopImmediatePropagation(); toggle(false); } }, true);
  document.body.append(sheet, bar);

  // a friend request or a challenge that waits: the same number as on Friends in the top bar
  const waiting = () => { const n = $('frBtn').hidden ? '' : $('frBtn').dataset.n || ''; for (const [b, name] of [[TABS.more, 'More'], [items[3], 'Friends']]) if (n) { b.dataset.n = n; b.setAttribute('aria-label', name + ', ' + n + ' waiting for you'); } else { delete b.dataset.n; b.removeAttribute('aria-label'); } };
  new MutationObserver(waiting).observe($('frBtn'), { attributes: true, attributeFilter: ['hidden', 'data-n'] }); waiting();

  // ----- which tab is lit -----
  function now() {
    if (!sheet.hidden || /\b(blsettings|bllookup)\b/.test(html.className)) return 'more';
    if (html.classList.contains('blhome')) return '';
    if (html.classList.contains('blpage') || html.classList.contains('bltrain')) { const p = document.querySelector('#blTop [data-page].on')?.dataset.page; return TABS[p] ? p : 'more'; }
    return ({ puz: 'puzzles', train: 'train', ana: 'analysis', edit: 'more' })[mode] || 'play';
  }
  function paint() { const on = now(); for (const k in TABS) k === on ? TABS[k].setAttribute('aria-current', 'page') : TABS[k].removeAttribute('aria-current'); }
  new MutationObserver(paint).observe(html, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(paint).observe($('blTop'), { attributes: true, attributeFilter: ['class'], subtree: true });
  const sync = syncModeUI; syncModeUI = function () { sync(); paint(); };

  const show = () => { if (html.classList.contains('mbar') !== S.menuBar) { html.classList.toggle('mbar', S.menuBar); dispatchEvent(new Event('resize')); } };
  const apply = applySettings; applySettings = function () { apply.apply(this, arguments); show(); };
  show(); paint();
})();
