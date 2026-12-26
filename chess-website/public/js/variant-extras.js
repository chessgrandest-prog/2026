// Variants: their name above the board with the rules one tap away, only the settings that do something, and no
// Rematch or Resign button while there is nobody to use it on.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
  const html = document.documentElement, pick = $('variant');

  // ----- the name, in the strip above the board. Checkers and 4-player have no strips, so it sits on their own line there -----
  const tag = el('button'), tagName = el('span'); tag.type = 'button'; tag.id = 'varTag'; tag.hidden = true;
  tag.append(tagName, el('i', '', '?'));
  const line = el('div'); line.id = 'altTop'; $('altBoard').before(line);
  const kind = () => !playMode() ? 'std' : alt.on ? alt.kind : VAR;
  let shown = '';
  function paintTag() {
    const k = kind(), name = VARS[k] || ALT[k], home = alt.on ? line : clockTop;
    tag.hidden = k === 'std';
    if (k === 'std') { shown = ''; return; }
    if (tag.parentElement !== home) { if (home === line) line.appendChild(tag); else clockTop.insertBefore(tag, clockTop.querySelector('.tm')); }
    if (shown !== k) { shown = k; tagName.textContent = name; tag.setAttribute('aria-label', name + ': show the rules'); }
  }

  const dlg = el('div', 'modal'), box = el('div', 'box'), h = el('h2'), p = el('p'), ok = el('button', 'primary', 'Got it');
  dlg.id = 'vrDlg'; dlg.hidden = true; ok.type = 'button'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'vrTitle'); h.id = 'vrTitle';
  box.append(h, p, ok); dlg.appendChild(box); document.body.appendChild(dlg);
  const close = () => { dlg.hidden = true; if (!tag.hidden) tag.focus(); };
  tag.onclick = () => { const k = kind(); h.textContent = VARS[k] || ALT[k]; p.textContent = VAR_HELP[k] || ''; dlg.hidden = false; ok.focus(); };
  ok.onclick = close; dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.hidden) { e.stopImmediatePropagation(); close(); } }, true);

  // ----- settings that do nothing in the chosen game are not shown -----
  function settings() {
    const v = customStart && mode !== 'net' ? 'std' : pick.value;
    html.classList.toggle('vOther', v !== 'std');      // one built-in computer opponent plays all of these
    html.classList.toggle('vAlt', !!ALT[v]);           // checkers and 4-player have no clock
    html.classList.toggle('vFour', v === 'fourp');     // you always play Red
    for (const o of [levelSel.options[5], levelSel.options[6]]) o.hidden = o.disabled = v !== 'std' && !o.selected;
  }
  pick.addEventListener('change', settings);

  // ----- online: Resign, Draw and Rematch only when there is a game and somebody on the other side -----
  function people() {
    const on = mode === 'net', open = on && !!net && !!net.conn && net.conn.open;
    html.classList.toggle('netAlone', on && !(open && net.started && netOver()));
  }

  const paint = () => { paintTag(); settings(); people(); };
  const sync = syncModeUI, after = altAfter, status = altStatus;
  syncModeUI = function () { sync(); paint(); };
  altAfter = function () { after(); paint(); };
  altStatus = function () { status(); paintTag(); people(); };

  // a game opened from the history starts at the beginning
  addEventListener('blreplay', () => {
    if (location.hash !== '#game') { history.pushState(null, '', '#game'); dispatchEvent(new PopStateEvent('popstate')); }
    document.querySelector('#lbBar .lbNav button').click();
    toast('Use the arrows to play it through, move by move.', { ms: 4000 });
  });
  paint();
})();
