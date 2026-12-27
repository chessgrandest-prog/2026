// The piece sets the player drew, in Settings under the ones that come with the site. Drawing happens on #draw (js/piece-studio.js).
(() => {
  'use strict';
  const { el, button } = window.blTools, block = el('div', 'sBlock'), cards = el('div', 'pieceGrid'), D = blDrawn;
  block.dataset.find = 'draw your own pieces drawing doodle custom piece set paint'; cards.id = 'myPieces'; cards.setAttribute('role', 'group'); cards.setAttribute('aria-label', 'Pieces you drew');
  block.append(el('b', 'mtHead', 'Drawn by you'), cards, el('p', 'sNote', 'Only you see these. Your opponents get normal pieces, so draw whatever you like.'));
  $('pieceSets').closest('.sBlock').after(block);
  const go = id => { window.blDrawOpen = id || 'new'; window.blGo('draw'); };
  const leave = b => { b.dataset.leave = ''; return b; };   // js/settings-page.js closes Settings when one of these is pressed
  let shown = '';
  function draw() {
    const key = JSON.stringify([D.all().map(s => [s.id, s.name, s.t]), S.pieces]); if (key === shown) return; shown = key;
    cards.replaceChildren(...D.all().map(s => {
      const w = el('div', 'mpCard'), b = button('', () => { S.pieces = s.id; applySettings(); }, 'pt' + (S.pieces === s.id ? ' on' : '')), prev = el('span', 'ptPrev'), l = el('span', 'ptSq l'), d = el('span', 'ptSq d'), e = leave(button('Edit', () => go(s.id), 'mpEdit'));
      const best = ['N', 'K', 'Q', 'B', 'R', 'P'].filter(p => D.drawn(s, 'w' + p) || D.drawn(s, 'b' + p)), a = best[0] || 'N', z = best[1] || a;
      l.append(pieceEl(a, s.id)); d.append(pieceEl(z.toLowerCase(), s.id)); prev.append(l, d); b.append(prev, el('span', '', s.name));
      b.setAttribute('aria-label', s.name + ' pieces, drawn by you'); b.setAttribute('aria-pressed', S.pieces === s.id); e.setAttribute('aria-label', 'Edit ' + s.name); w.append(b, e); return w;
    }));
    if (!D.full()) { const n = leave(button('', () => go(), 'mtNew mpNew')); n.append(el('i', '', '+'), el('b', '', 'Draw your own')); n.firstChild.setAttribute('aria-hidden', 'true'); cards.append(n); }
  }
  const render = renderSettings; renderSettings = function () { render(); draw(); };
  draw();
})();
