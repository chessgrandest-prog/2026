// The piece sets the player made, in Settings under the ones that come with the site.
// Building them from parts happens on #build (js/piece-builder.js), drawing on #draw (js/piece-studio.js).
(() => {
  'use strict';
  const { el, button } = window.blTools, block = el('div', 'sBlock'), cards = el('div', 'pieceGrid'), D = blDrawn;
  block.dataset.find = 'draw build your own pieces drawing doodle custom piece set paint creator character parts hats randomize'; cards.id = 'myPieces'; cards.setAttribute('role', 'group'); cards.setAttribute('aria-label', 'Pieces you made');
  block.append(el('b', 'mtHead', 'Made by you'), cards, el('p', 'sNote', 'Only you see these. Your opponents get normal pieces, so go as far as you like.'));
  $('pieceSets').closest('.sBlock').after(block);
  const go = (id, build) => { window[build ? 'blBuildOpen' : 'blDrawOpen'] = id || 'new'; window.blGo(build ? 'build' : 'draw'); };
  const leave = b => { b.dataset.leave = ''; return b; };   // js/settings-page.js closes Settings when one of these is pressed
  let shown = '';
  function draw() {
    const key = JSON.stringify([D.all().map(s => [s.id, s.name, s.t]), S.pieces]); if (key === shown) return; shown = key;
    cards.replaceChildren(...D.all().map(s => {
      const w = el('div', 'mpCard'), b = button('', () => { S.pieces = s.id; applySettings(); }, 'pt' + (S.pieces === s.id ? ' on' : '')), prev = el('span', 'ptPrev'), l = el('span', 'ptSq l'), d = el('span', 'ptSq d'), e = leave(button('Edit', () => go(s.id, !!s.m), 'mpEdit'));
      const best = ['N', 'K', 'Q', 'B', 'R', 'P'].filter(p => s.m || D.drawn(s, 'w' + p) || D.drawn(s, 'b' + p)), a = best[0] || 'N', z = best[1] || a;
      l.append(pieceEl(a, s.id)); d.append(pieceEl(z.toLowerCase(), s.id)); prev.append(l, d); b.append(prev, el('span', '', s.name));
      b.setAttribute('aria-label', s.name + ' pieces, made by you'); b.setAttribute('aria-pressed', S.pieces === s.id); e.setAttribute('aria-label', 'Edit ' + s.name); w.append(b, e); return w;
    }));
    if (!D.full()) for (const [text, build] of [['Build your own', true], ['Draw your own', false]]) { const n = leave(button('', () => go('', build), 'mtNew mpNew')); n.append(el('i', '', '+'), el('b', '', text)); n.firstChild.setAttribute('aria-hidden', 'true'); cards.append(n); }
  }
  const render = renderSettings; renderSettings = function () { render(); draw(); };
  draw();
})();
