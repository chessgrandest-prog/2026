(() => {
  const $ = id => document.getElementById(id), page = $('blProfile'), note = page.querySelector('p'), title = page.querySelector('h2');
  const TABS = [['Account', () => $('acctBtn'), 'acctDlg'], ['Stats', () => $('statsBtn'), 'histDlg'], ['Friends', () => $('frBtn'), 'frDlg'],
    ['Achievements', () => $('achBtn'), 'achDlg'], ['Leaderboards', () => ({click:window.blBoardsOpen}), 'lbDlg']];
  const shut = () => document.querySelectorAll('.modal.blInline').forEach(m => {
    m.classList.remove('blInline');   // first, so the panel is allowed to close
    if (!m.hidden) { const c = [...m.querySelectorAll('button')].find(b => /^(close|done)$/i.test(b.textContent.trim())); c ? c.click() : m.hidden = true; }
  });
  const tabs = TABS.map(([name, opener, id]) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role','tab'); b.textContent = name;
    b.onclick = () => {
      shut(); title.textContent = 'Your profile'; tabs.forEach(t => t.setAttribute('aria-selected', t === b)); note.textContent = '';
      const o = opener();
      if (!o || (id === 'frDlg' && o.hidden)) { note.textContent = id === 'frDlg' ? 'Sign in on the Account tab to see your friends.' : 'This is still loading. Try the tab again in a moment.'; return; }
      o.click(); const m = $(id); if (m) { m.classList.add('blInline'); [...m.querySelectorAll('button')].forEach(x => { if (/^(close|done)$/i.test(x.textContent.trim())) x.classList.add('blClose'); }); }
    };
    page.querySelector('[role="tablist"]').appendChild(b); return b;
  });
  window.blProfileClose = () => { shut(); title.textContent = 'Your profile'; };
  window.blShowFriends = () => tabs[2].click();
  window.blShowPlayer = name => { shut(); title.textContent = name + '\u2019s profile'; $('prDlg').classList.add('blInline'); };
  window.blProfileOpen = () => tabs[0].click();
  // the account buttons get their actions once the whole page has been read, so opening straight on this page waits for that
  if (location.hash === '#profile') document.addEventListener('DOMContentLoaded', () => { if (location.hash === '#profile') dispatchEvent(new PopStateEvent('popstate')); });
})();
