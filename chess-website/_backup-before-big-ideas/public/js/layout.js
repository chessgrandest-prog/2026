// Small changes to the page that css/layout.css needs: marks, headings and labels.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };

  // Flip and Focus do nothing on a page without a board
  for (const b of document.querySelectorAll('#blTop>button')) if (/^(Flip|Focus)/.test(b.textContent)) b.classList.add('needBoard');

  // Play: say what a click does
  const wrap = document.querySelector('#blLobby .blWrap'), tiles = wrap.querySelector('.blTiles'), side = wrap.querySelector('.blSide');
  const head = document.createElement('div'), left = document.createElement('div');
  head.className = 'lyHead'; head.append(el('h2', 'Play'), el('p', 'Pick a clock and the computer sits down across from you.'));
  tiles.before(left); left.append(el('h3', 'Against the computer'), tiles);
  wrap.prepend(head); side.prepend(el('h3', 'Other ways to play'));
  side.querySelector('button').textContent = 'Choose the bot first';
  const free = tiles.firstElementChild.querySelector('span'); if (free && !free.textContent) free.textContent = 'No clock';

  // Settings: the short list of keys leads to the whole one
  const keys = [...settingsEl.querySelectorAll('.sGrp')].find(g => g.querySelector('h3')?.textContent === 'Keys');
  if (keys && window.blKeys) {
    const row = document.createElement('div'), btn = el('button', 'See every key'); row.className = 'sBtns';
    btn.type = 'button'; btn.className = 'small'; btn.onclick = () => window.blKeys(); row.append(btn); keys.append(row);
  }
})();
