// The crowd. People who watch a game can throw things at it (tomatoes, applause ...). The players and the other watchers see them fly
// right away, with the name of who threw them, and the card at the end of a game counts them. accounts/hub.js passes it on.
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
    d.title = 'The players see it right away, with your name on it'; return d;
  }

  // ----- flying: over the small board of a tournament when that is showing, else over the big one -----
  let flying = 0;
  // small: on a player's own board, where it lands at the edge and does not hide the position
  function fly(kind, over, by, small) {
    const k = KINDS[kind]; if (!k || flying > 7) return;
    const on = over || [...document.querySelectorAll('.toWatch .pgBoard')].find(b => b.offsetWidth) || $('board'), r = on.getBoundingClientRect(); if (!r.width || document.hidden) return;
    const x = el('span', 'crFly'), icon = el('i', '', k[0]), size = Math.max(30, Math.min(small ? 46 : 72, r.width / 7)), side = Math.random(); x.setAttribute('aria-hidden', 'true');
    Object.assign(x.style, { left: r.left + r.width * (small ? side < .5 ? .07 : .93 : .12 + side * .76) + 'px', top: r.top + r.height * (.12 + Math.random() * .7) + 'px', fontSize: size + 'px' });
    x.append(icon); document.body.append(x); flying++;
    const calm = S.calm || still.matches, turn = Math.random() * 50 - 25, from = innerHeight - r.top, time = { duration: calm ? 1200 : kind ? 1500 : 1900, easing: 'ease-out' };
    if (by) { const b = el('b', '', by); b.style.top = size * .62 + 'px'; x.append(b); b.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: .2 }, { opacity: 1, offset: .32 }, { opacity: 1, offset: .8 }, { opacity: 0, offset: 1 }], time); }
    const a = icon.animate(calm ? { opacity: [0, 1, 1, 0] } : kind
      ? [{ opacity: 0, transform: 'translate(-50%,40px) scale(.6)' }, { opacity: 1, transform: `translate(-50%,-50%) rotate(${turn / 2}deg) scale(1.1)`, offset: .25 }, { opacity: 1, transform: 'translate(-50%,-55%)', offset: .75 }, { opacity: 0, transform: 'translate(-50%,-130%)' }]
      : [{ opacity: 1, transform: `translate(-50%,${from}px) rotate(${turn * 12}deg) scale(1.6)`, easing: 'cubic-bezier(.2,.7,.4,1)' }, { opacity: 1, transform: `translate(-50%,-50%) rotate(${turn}deg) scale(1)`, offset: .3 }, { opacity: 1, transform: `translate(-50%,-50%) rotate(${turn}deg) scale(1.5,.8)`, offset: .36 }, { opacity: 1, transform: `translate(-50%,-45%) rotate(${turn}deg) scale(1.35,1)`, offset: .75 }, { opacity: 0, transform: `translate(-50%,0) rotate(${turn}deg) scale(1.2,1.2)` }], time);
    a.onfinish = a.oncancel = () => { x.remove(); flying--; };
  }

  // ----- news of a throw. Players get m.ply and the game it was meant for, other watchers only see it fly -----
  const box = $('goCrowd'), names = m => cleanName(m.by) || 'Somebody'; let now = null;   // {seq, list: [half moves played, kind, name]}
  function told(m) {
    if (!KINDS[m.kind]) return;
    if (m.ply === undefined) return fly(m.kind, null, names(m));
    if (!S.crowd || !Number.isInteger(m.ply) || !(m.gid ? mode === 'net' && !!net && net.gid === m.gid : m.id === String(gameSeq) && mode !== 'net')) return;
    if (!now || now.seq !== gameSeq) now = { seq: gameSeq, list: [] };
    if (now.list.length < 400) now.list.push([m.ply, m.kind, names(m)]);
    draw(); fly(m.kind, goDlg.hidden ? $('board') : goDlg.querySelector('.box'), names(m), true);
  }
  const most = list => { const n = new Map(); for (const x of list) n.set(x, (n.get(x) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]); }, times = n => n > 1 ? '\u00D7' + n : '';
  function draw() {   // the line on the card at the end of the game
    box.hidden = !now || now.seq !== gameSeq; if (box.hidden) return;
    const row = el('div', 'crRow'), people = most(now.list.map(x => x[2])), who = el('div', 'crWho');
    for (const [i, n] of most(now.list.map(x => x[1]))) { const s = el('span', '', KINDS[i][0]); s.append(el('b', '', '\u00D7' + n)); s.setAttribute('role', 'img'); s.setAttribute('aria-label', n + ' ' + KINDS[i][2]); row.append(s); }
    for (const [name] of people.slice(0, 4)) { const p = el('span'); p.append(el('b', '', name), ' ' + most(now.list.filter(x => x[2] === name).map(x => x[1])).map(([i, n]) => KINDS[i][0] + times(n)).join(' ')); who.append(p); }
    if (people.length > 4) who.append(el('span', '', 'and ' + (people.length - 4) + ' more'));
    const [p, n] = most(now.list.map(x => x[0]))[0], e = log[p - 1], plain = !(window.__ghost && window.__ghost.touched());
    box.replaceChildren(el('strong', '', 'The crowd had opinions'), row, who);
    if (plain && e && n > 1) box.append(el('small', '', 'Loudest after ' + Math.ceil(p / 2) + (p % 2 ? '. ' : '... ') + e.san + '.'));
  }
  const kept = () => toast('Only you saw that. This board is haunted, and a tomato with your name on it would be a confession.', { ms: 7000 });
  const card = showGameOver; showGameOver = function () { const r = card.apply(this, arguments); draw(); return r; };

  $('specThrow').append(buttons());
  window.blCrowd = { fly, buttons, told, kept, fresh };
})();
