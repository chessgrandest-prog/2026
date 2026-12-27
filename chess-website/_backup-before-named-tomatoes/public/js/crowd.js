// The crowd. People who watch a game can throw things at it (tomatoes, applause ...). The other watchers see them fly right away.
// The players hear about it when the game is over, and never who it was. accounts/hub.js counts and passes it on.
// The switch for players is S.crowd ("Hear from the crowd").
(() => {
  'use strict';
  const { el, button } = window.blPuzzlePage, still = matchMedia('(prefers-reduced-motion: reduce)');
  const KINDS = [['\uD83C\uDF45', 'Throw a tomato', 'tomato'], ['\uD83D\uDC4F', 'Applaud', 'round of applause'], ['\uD83D\uDE31', 'Gasp', 'gasp'], ['\uD83E\uDD21', 'Honk', 'clown'], ['\uD83D\uDD25', 'That was hot', 'fire']];
  const MOST = 20, WAIT = 750;   // as in accounts/hub.js

  // ----- throwing -----
  let left = MOST, game = '', until = 0;
  // game: something that is different for every game, so that everybody gets new tomatoes
  const fresh = id => { if (id !== game) { game = id; left = MOST; } };
  function buttons() {
    const d = el('div', 'crThrow'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'React to this game');
    KINDS.forEach(([icon, what], kind) => {
      const b = button('', icon, () => {
        if (Date.now() < until) return;
        if (!left) return toast('You are out of tomatoes. The next game comes with new ones.');
        if (!window.__acct.live({ t: 'react', kind })) return toast('Not connected right now. Try again in a moment.');
        left--; until = Date.now() + WAIT; d.classList.add('wait'); setTimeout(() => d.classList.remove('wait'), WAIT); fly(kind);
      });
      b.title = what; b.setAttribute('aria-label', what); d.append(b);
    });
    d.title = 'The players see this after the game, but not who threw it'; return d;
  }

  // ----- flying: over the small board of a tournament when that is showing, else over the big one -----
  function fly(kind, over) {
    const k = KINDS[kind]; if (!k) return;
    const on = over || [...document.querySelectorAll('.toWatch .pgBoard')].find(b => b.offsetWidth) || $('board'), r = on.getBoundingClientRect(); if (!r.width || document.hidden) return;
    const x = el('span', 'crFly' + (kind ? '' : ' splat'), k[0]), size = Math.max(30, Math.min(72, r.width / 7)); x.setAttribute('aria-hidden', 'true');
    Object.assign(x.style, { left: r.left + r.width * (.12 + Math.random() * .76) + 'px', top: r.top + r.height * (.12 + Math.random() * .7) + 'px', fontSize: size + 'px' });
    document.body.append(x);
    const calm = S.calm || still.matches, turn = Math.random() * 50 - 25, from = innerHeight - r.top;
    const a = x.animate(calm ? { opacity: [0, 1, 1, 0] } : kind
      ? [{ opacity: 0, transform: 'translate(-50%,40px) scale(.6)' }, { opacity: 1, transform: `translate(-50%,-10px) rotate(${turn / 2}deg) scale(1.1)`, offset: .25 }, { opacity: 1, transform: 'translate(-50%,-40px)', offset: .7 }, { opacity: 0, transform: 'translate(-50%,-90px)' }]
      : [{ opacity: 1, transform: `translate(-50%,${from}px) rotate(${turn * 12}deg) scale(1.6)`, easing: 'cubic-bezier(.2,.7,.4,1)' }, { opacity: 1, transform: `translate(-50%,-50%) rotate(${turn}deg) scale(1)`, offset: .3 }, { opacity: 1, transform: `translate(-50%,-50%) rotate(${turn}deg) scale(1.5,.8)`, offset: .36 }, { opacity: 1, transform: `translate(-50%,-30%) rotate(${turn}deg) scale(1.35,1)`, offset: .75 }, { opacity: 0, transform: `translate(-50%,30%) rotate(${turn}deg) scale(1.2,1.2)` }],
    { duration: calm ? 1200 : kind ? 1500 : 1900, easing: 'ease-out' });
    a.onfinish = a.oncancel = () => x.remove();
  }

  // ----- the players, after the game -----
  const box = $('goCrowd'); let now = null;   // {seq, list}
  const count = n => KINDS.map((k, i) => [i, n.filter(x => x[1] === i).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  function told(m) {
    if (!S.crowd || !Array.isArray(m.list) || !(m.gid ? mode === 'net' && !!net && net.gid === m.gid : m.id === String(gameSeq) && mode !== 'net')) return;
    const list = m.list.filter(x => Array.isArray(x) && KINDS[x[1]] && Number.isInteger(x[0])).slice(0, 800); if (!list.length) return;
    if (!now || now.seq !== gameSeq) now = { seq: gameSeq, list: [] };
    now.list.push(...list); clearTimeout(now.t); now.t = setTimeout(show, 700, list, now);   // both players' watchers come as two messages, and the card needs a moment
  }
  function show(list, mine) {
    if (mine !== now || now.seq !== gameSeq) return;
    draw(); const card = !goDlg.hidden;
    if (!card) { const c = count(now.list); toast('From the crowd: ' + c.map(([i, n]) => KINDS[i][0] + (n > 1 ? ' \u00D7' + n : '')).join('  '), { ms: 6000 }); }
    now.list.slice(-14).forEach((x, i) => setTimeout(() => { if (now === mine && goDlg.hidden !== card) fly(x[1], card ? goDlg.querySelector('.box') : null); }, i * 130));
  }
  function draw() {
    box.hidden = !now || now.seq !== gameSeq; if (box.hidden) return;
    const c = count(now.list), row = el('div', 'crRow'); for (const [i, n] of c) { const s = el('span', '', KINDS[i][0]); s.append(el('b', '', '\u00D7' + n)); s.setAttribute('role', 'img'); s.setAttribute('aria-label', n + ' ' + KINDS[i][2]); row.append(s); }
    const by = new Map(); for (const [p] of now.list) by.set(p, (by.get(p) || 0) + 1);
    const [p, n] = [...by].sort((a, b) => b[1] - a[1])[0], e = log[p - 1], plain = !(window.__ghost && window.__ghost.touched());
    box.replaceChildren(el('strong', '', 'The crowd had opinions'), row);
    if (plain && e && now.list.length > 1) box.append(el('small', '', (n > 1 ? 'Loudest' : 'The first one came') + ' after ' + Math.ceil(p / 2) + (p % 2 ? '. ' : '... ') + e.san + '.'));
  }
  const card = showGameOver; showGameOver = function () { const r = card.apply(this, arguments); draw(); return r; };

  $('specThrow').append(buttons());
  window.blCrowd = { buttons, fly, told, fresh };
})();
