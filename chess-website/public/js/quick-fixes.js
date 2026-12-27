// Small repairs that sit on top of the main script: the buttons under the board on phones, a panel that gets out of the way,
// a computer opponent that keeps its strength for the whole game, and a status line that knows who won.
(() => {
  'use strict';
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
  const html = document.documentElement, phone = matchMedia('(max-width:960px)');   // phones and upright tablets
  const netPlaying = () => mode === 'net' && !!net && (alt.on ? !!alt.live && !alt.st.over : !over && (netReady || !!net.grace));
  const botPlaying = () => mode === 'cpu' && !window.blBots?.fight && (alt.on ? !alt.st.over && alt.notes.length >= 2 : !over && log.length >= 2);

  // ----- phones: the buttons that matter, under the board -----
  // Each one presses the real button in the panel, so there is only one place where anything happens.
  const bar = el('div'); bar.id = 'actBar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Actions'); bar.hidden = true;
  $('clockBot').after(bar);
  let painted = '';
  const real = id => ({src:$(id)});
  const openChat = () => { setDrawer(true); $('chatBox').scrollIntoView({block:'center'}); };
  // a tablet has no drawer: its panel is further down the page
  const reveal = q => { setDrawer(true); if (innerWidth > 720 || html.classList.contains('nodrawer')) $(q).scrollIntoView({block:'nearest', behavior:'smooth'}); };
  const openPanel = () => reveal(mode === 'train' ? 'trainWrap' : mode === 'puz' ? 'runWrap' : 'setupCard');
  function wanted() {
    if (mode === 'puz' && puzKind === 'classic') return puz && puz.done ? [...($('puzAna') ? [real('puzAna')] : []), real('newBtn')] : [real('hintBtn'), real('solveBtn'), real('newBtn')];
    if (mode === 'puz') {
      const live = run && ['prep', 'count', 'live'].includes(run.state);
      if (puzKind === 'battle' && !live && $('newBtn').disabled) return [{text:'Set up a battle', main:true, fn:openPanel}];
      return live ? [{src:$('skipBtn'), text:'Skip'}, {src:$('newBtn'), main:false}] : [real('newBtn'), {text:run && run.state === 'over' ? 'Results' : 'Options', fn:openPanel}];
    }
    if (mode === 'ana' && AN && AN.retry) return [...(AN.retry.state === 'ask' ? [{text:'Show the answer', fn:retrySolution}] : []), {text:AN.retry.state === 'ask' ? 'Skip' : AN.retry.idx + 1 < AN.retry.list.length ? 'Next' : 'Done', main:AN.retry.state !== 'ask', fn:retryNext}];
    if (mode === 'ana') return AN && AN.puzzle ? [...(AN.tried ? [real('puzMine')] : []), {text:'Back to puzzles', main:true, fn:() => $('puzBack').click()}] : [];
    if (mode === 'train') {
      if (TR.view === 'menu') return [{text:'Choose a drill', fn:openPanel}];
      if (!['run', 'end', 'opn'].includes(TR.view)) return [];   // the other drills already have their buttons under the board
      const first = document.querySelector('#trainWrap .trBtns');
      return first ? [...first.children].map(src => ({src, open:/^Show idea$/.test(src.textContent)})) : [];   // the idea is written in the panel
    }
    if (mode === 'net') {
      if (netPlaying()) return [...(alt.on ? [] : [real('drawBtn')]), real('resignBtn'), ...($('chatBox').hidden ? [] : [{text:'Chat', fn:openChat, dot:Chat.unread > 0}])];
      return net && net.started ? [real('newBtn'), ...(alt.on ? [] : [real('anaBtn')])] : [{text:'Set up an online game', main:true, fn:openPanel}];
    }
    if (mode === 'cpu' || mode === 'two') {
      if (alt.on ? alt.st.over : over) return [real('newBtn'), ...(alt.on ? [] : [real('anaBtn')])];
      if (window.blBots?.fighting()) return [real('newBtn')];
      return [{src:$('undoBtn'), text:'Undo'}, ...(botPlaying() ? [real('resignBtn')] : []), {src:$('newBtn'), main:!botPlaying() && !(alt.on ? alt.notes : log).length}];
    }
    return [];
  }
  function paint() {
    const list = phone.matches ? wanted() : [];
    const info = list.map(w => ({...w, text:w.text || w.src.textContent.trim(), off:!!w.src && w.src.disabled, main:w.main ?? (!!w.src && w.src.classList.contains('primary'))}));
    const sig = info.map(w => [w.text, w.off, w.main, w.dot].join()).join('|');
    bar.hidden = !info.length;
    if (sig === painted && bar.childElementCount === info.length) { live = info; return; }
    painted = sig; live = info;
    bar.replaceChildren(...info.map((w, i) => {
      const b = el('button', (w.main ? 'primary' : '') + (w.dot ? ' news' : ''), w.text); b.type = 'button'; b.disabled = w.off;
      b.onclick = () => { const now = live[i]; if (!now) return; if (now.fn) now.fn(); else { now.src.click(); if (now.open) setDrawer(true); } };
      return b;
    }));
  }
  let live = [], queued = false;
  const repaint = () => { if (!queued) { queued = true; queueMicrotask(() => { queued = false; paint(); locks(); }); } };
  for (const box of [document.querySelector('.btns'), $('trainWrap'), $('chatBox'), $('drawerBtn')])
    new MutationObserver(repaint).observe(box, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['disabled', 'class', 'hidden']});
  phone.addEventListener('change', repaint);

  // ----- phones: the panel closes when something starts -----
  for (const name of ['runStart', 'runGo']) { const old = window[name]; window[name] = function () { closeDrawer(); return old.apply(this, arguments); }; }
  $('trainWrap').addEventListener('click', e => { const b = e.target.closest('.trBtns button'); if (b && !/idea$|^Menu$/.test(b.textContent)) closeDrawer(); }, true);
  document.querySelector('.btns').addEventListener('click', e => { if (e.target.closest('button')) closeDrawer(); });

  // ----- the status line: green is for winning -----
  function tone() {
    let lost = false;
    if (statusEl.classList.contains('over') && (mode === 'cpu' && human || mode === 'net' || mode === 'li')) {
      const s = statusEl.textContent, won = s.match(/(\w+) wins/), me = !alt.on ? colorName(human) : alt.kind === 'fourp' ? FPN[alt.human] : colorName(alt.human);
      lost = won ? won[1] !== me : /computers win|finish last/.test(s);
    }
    statusEl.classList.toggle('lost', lost);
    statusEl.classList.toggle('drawn', statusEl.classList.contains('over') && /\bdraw\b/i.test(statusEl.textContent));
  }
  for (const name of ['computeStatus', 'altStatus']) { const old = window[name]; window[name] = function () { old(); tone(); }; }

  // ----- the computer keeps the strength it started with -----
  const LOCKED = ['level', 'cpuKind', 'maiaElo', 'leelaLevel', 'patLevel', 'botWho'];
  const was = {};
  const note = () => { for (const id of LOCKED) if ($(id)) was[id] = $(id).value; };
  const ask = (yes, no) => confirmDialog({title:'Change the computer\u2019s strength?', text:'That starts a new game, and this one will be lost.', ok:'New game', cancel:'Keep playing', danger:true}).then(ok => ok ? yes() : no && no());
  const fresh = () => { pendingStart = customStart; newGame(); };
  let pass = false;
  addEventListener('change', e => {
    const s = e.target;
    if (pass || !s || !LOCKED.includes(s.id) || !botPlaying() || was[s.id] === undefined || s.value === was[s.id]) return;
    e.stopImmediatePropagation();
    const want = s.value; s.value = was[s.id];
    ask(() => { gen++; s.value = want; pass = true; try { s.dispatchEvent(new Event('change', {bubbles:true})); } finally { pass = false; } note(); fresh(); });
  }, true);
  for (const type of ['input', 'change']) addEventListener(type, e => {   // the slider for a custom strength
    if (e.target.id !== 'eloRange' || !botPlaying() || levelSel.value !== '5') return;
    e.stopImmediatePropagation();
    $('eloVal').textContent = e.target.value;
    if (type === 'input') return;
    const want = +e.target.value;
    if (want === bot.custom) return;
    ask(() => { bot.custom = want; saveBot(); updateBotUI(); fresh(); }, updateBotUI);
  }, true);

  // ----- online games: only what you can use right now -----
  function locks() { document.body.classList.toggle('netPlaying', netPlaying()); document.body.classList.toggle('botPlaying', botPlaying()); document.body.classList.toggle('gameOn', mode !== 'puz' && inProgress()); }

  const sync = syncModeUI, after = altAfter;
  let started = false;
  const settle = () => { locks(); repaint(); const on = netPlaying(); if (on && !started) closeDrawer(); started = on; };   // an online game just started: show the board
  syncModeUI = function () { sync(); note(); settle(); };
  altAfter = function () { after(); settle(); };

  // ----- strengths with a number, for normal chess -----
  const NAMES = ['Casual', 'Club', 'Strong', 'Master', 'Maximum'], ELO = [500, 1500, 2000, 2600, 3200];
  const label = () => {
    const normal = !VARS[$('variant').value] || $('variant').value === 'std';
    NAMES.forEach((n, i) => { const t = normal && !ALT[$('variant').value] ? `${n} (about ${ELO[i]})` : n; if (levelSel.options[i].textContent !== t) levelSel.options[i].textContent = t; });
    $('setupSum').textContent = setupSummary();
  };
  $('variant').addEventListener('change', label); label();
  levelSel.title = 'Ratings are the engine\u2019s own scale, not ratings from games against people.';

  // ----- a number for waiting friend requests and challenges, where people can see it -----
  const fr = $('frBtn'), top = $('blTop'), tab = [...document.querySelectorAll('#blProfile [role="tab"]')].find(b => b.textContent === 'Friends');
  const prof = top && top.querySelector('[data-page="profile"]');
  if (prof && tab) {
    const b = el('button', '', 'Friends'); b.type = 'button'; b.id = 'blFriends';
    b.onclick = () => { if (location.hash !== '#profile' || !html.classList.contains('blpage')) prof.click(); window.blShowFriends(); };
    prof.before(b);
    const show = () => {
      b.hidden = fr.hidden;
      for (const x of [b, tab]) if (fr.dataset.n) { x.dataset.n = fr.dataset.n; x.setAttribute('aria-label', 'Friends, ' + fr.dataset.n + ' waiting for you'); } else { delete x.dataset.n; x.removeAttribute('aria-label'); }
    };
    new MutationObserver(show).observe(fr, {attributes:true, attributeFilter:['hidden', 'data-n']}); show();
  }

  if (cur && !alt.on) { computeStatus(); syncModeUI(); } else repaint();
})();
