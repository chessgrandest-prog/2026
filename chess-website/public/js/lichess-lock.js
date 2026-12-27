// While a Lichess game is being played in this browser, nothing on the site may help with it. Lichess bans people for that.
// This file is loaded before everything else: it knows whether such a game is going (in this tab or another one), keeps the
// engines quiet, and stops clicks and addresses that lead away from the board. js/lichess.js plays the game itself.
(() => {
  'use strict';
  const KEY = 'blunderland.li.live', TAB = 'blunderland.li.tab', HOURS = 6;   // no 10 to 30 minute game lasts that long
  let me = ''; try { me = sessionStorage.getItem(TAB) || ''; if (!me) sessionStorage.setItem(TAB, me = Math.random().toString(36).slice(2)); } catch (e) { me = 'x' + Math.random(); }
  let game = null, cover = null;
  function read() {
    try { game = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* storage is off: this tab still knows */ }
    if (game && !(typeof game.id === 'string' && Date.now() - game.from < HOURS * 36e5)) game = null;
    paint();
  }
  const write = () => { try { game ? localStorage.setItem(KEY, JSON.stringify(game)) : localStorage.removeItem(KEY); } catch (e) {} paint(); };
  const on = () => !!game, mine = () => !!game && game.tab === me;
  const say = () => { if (typeof toast === 'function') toast('Not during a Lichess game. Help gets people banned there. Finish it first, or resign.', { ms: 5000 }); };

  // ----- the engines: they may get ready, but nobody may ask them anything -----
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (m) {
    if (on() && (typeof m !== 'string' || /^\s*go\b/.test(m))) return;
    return post.apply(this, arguments);
  };

  // ----- the tab with the game: only the board, its moves and the settings answer -----
  const OPEN = '.stage,#modeTabs [data-m="play"],#moves,#lbBar,#settings,#promo,#cfmDlg,#keyDlg,#toasts,#stealthOverlay,#liCover,#flipBtn,#focusBtn,#focusExit,#setBtn,#fsBtn,#blKeysBtn,#drawerBtn,#kbBox';
  const TOP = /^(Flip|Focus \(Z\)|Settings)$/;
  addEventListener('click', e => {
    if (!mine() || !e.target.closest || !e.target.closest('button,a,label,select,input,[role="tab"],[onclick]') || e.target.closest(OPEN)) return;
    const b = e.target.closest('#blTop button'); if (b && TOP.test(b.textContent)) return;
    e.preventDefault(); e.stopImmediatePropagation(); say();
  }, true);
  addEventListener('popstate', e => {
    if (!mine() || /^#?(game|settings.*)?$/.test(location.hash.slice(1)) && location.hash) return;
    e.stopImmediatePropagation(); history.replaceState(null, '', '#game'); say();
  }, true);

  // ----- every other tab: covered until the game is over -----
  function paint() {
    const want = on() && !mine();
    document.documentElement.classList.toggle('lilock', mine());
    if (want === !!cover) return;
    if (!want) { cover.remove(); cover = null; for (const x of document.body.children) x.inert = false; return; }
    const el = (tag, text, fn) => { const x = document.createElement(tag); x.textContent = text; if (fn) { x.type = 'button'; x.onclick = fn; } return x; };
    const box = document.createElement('div'), row = document.createElement('div'), note = el('p', ''); cover = document.createElement('div'); cover.id = 'liCover'; cover.setAttribute('role', 'alertdialog'); cover.setAttribute('aria-label', 'A Lichess game is going');
    note.setAttribute('role', 'status');
    row.append(Object.assign(el('button', 'Play it in this tab', () => window.blLichess?.take()), { className: 'primary' }), el('button', 'Is it over?', async () => {
      note.textContent = 'Asking Lichess\u2026'; const over = await window.blLichess?.check(); if (!over && cover) note.textContent = over === false ? 'Still going. Nice try.' : 'Lichess did not answer. Try again in a moment.';
    }));
    box.append(el('h2', 'You are in a Lichess game'), el('p', 'It is open in another tab. Until it is over, this one stays shut: an engine next to a real game is how accounts get banned.'), row, note);
    cover.append(box);
    const put = () => { if (!cover) return; for (const x of document.body.children) if (x !== cover && x.id !== 'stealthOverlay') x.inert = true; document.body.append(cover); try { Eng.stop(); } catch (e) {} };
    document.body ? put() : addEventListener('DOMContentLoaded', put);
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', put);   // the rest of the page was not there yet
  }
  addEventListener('storage', e => { if (e.key === KEY || e.key === null) { read(); window.blLichess?.changed(); } });
  addEventListener('pageshow', read);

  window.blLock = {
    on, mine, say, game: () => game,
    fresh: () => !!game && Date.now() - game.t < 70000,   // a hidden tab may only get to say so once a minute
    set: (id, more) => { game = { id, from: Date.now(), ...more, tab: me, t: Date.now() }; write(); },
    beat: () => { if (mine()) { game.t = Date.now(); write(); } },
    clear: id => { if (game && (!id || game.id === id)) { game = null; write(); } }
  };
  read();
})();
