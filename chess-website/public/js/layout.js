// Small changes to the page that css/layout.css needs: marks, headings and labels.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };

  // Flip and Focus do nothing on a page without a board
  for (const b of document.querySelectorAll('#blTop>button')) if (/^(Flip|Focus)/.test(b.textContent)) b.classList.add('needBoard');

  // Settings: the short list of keys leads to the whole one
  const keys = [...settingsEl.querySelectorAll('.sGrp')].find(g => g.querySelector('h3')?.textContent === 'Keys');
  if (keys && window.blKeys) {
    const row = document.createElement('div'), btn = el('button', 'See every key'); row.className = 'sBtns';
    btn.type = 'button'; btn.className = 'small'; btn.onclick = () => window.blKeys(); row.append(btn); keys.append(row);
  }
})();
