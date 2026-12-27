// Phones and upright tablets: the board makes room for the buttons, and the words that matter are on the screen
// instead of in the closed panel.
(() => {
  'use strict';
  const html = document.documentElement, small = matchMedia('(max-width:960px)'), handle = $('drawerBtn'), bar = $('actBar');
  const note = document.createElement('div'); note.id = 'stNote'; note.hidden = true; bar.after(note);

  // ----- under the board: the opening trainer's explanation, and the rules of a puzzle mode before it starts -----
  function text() {
    if (mode === 'train' && TR.view === 'opn' && TR.O && (TR.O.learn || TR.O.done)) return TR.O.note || '';
    if (mode === 'puz' && puzKind !== 'classic' && (!run || run.state === 'idle')) return $('runBlurb').textContent;
    return '';
  }
  // how far down the page the board and its buttons may go
  const floor = () => handle.offsetParent && innerWidth <= 720 ? innerHeight - handle.offsetHeight - (parseFloat(getComputedStyle(panelEl).bottom) || 0) : 0;

  // ----- a variant with pockets or dice needs more height: the board gives some of its own -----
  let given = 0, width = 0;
  function fit() {
    const on = floor() && playMode() && !html.classList.contains('focus');
    html.classList.toggle('tight', !!on && !alt.on && (VAR === 'crazy' || VAR === 'dice'));
    let want = 0;
    if (on) {
      const last = bar.offsetParent ? bar : $('lbBar') && $('lbBar').offsetParent ? $('lbBar') : null;
      if (!last) return;
      want = Math.max(0, Math.min(innerWidth * .3, Math.ceil(last.getBoundingClientRect().bottom + scrollY + 8 - floor() + given)));
      if (innerWidth === width && want < given && VAR === kept) want = given;   // no jumping while the browser's own bars slide in and out
    }
    width = innerWidth; kept = VAR;
    if (want !== given) { given = want; html.style.setProperty('--give', want + 'px'); }
  }
  let kept = 'std';

  function paint() {
    const t = small.matches ? text() : '';
    const guide = t && mode === 'train' && TR.O && TR.O.it.guide || '', key = t + guide;
    if (note.dataset.key !== key) { note.dataset.key = key; note.replaceChildren(t, ...(guide ? [window.blGuide(guide)] : [])); note.scrollTop = 0; }
    note.hidden = !t;
    if (t) { const f = floor(); note.style.maxHeight = f ? Math.max(66, f - note.getBoundingClientRect().top - scrollY - 10) + 'px' : ''; }
    fit();
  }
  let queued = false;
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } };
  const sync = syncModeUI, after = altAfter;
  syncModeUI = function () { sync(); later(); };
  altAfter = function () { after(); later(); };
  addEventListener('resize', later); small.addEventListener('change', later);
  new MutationObserver(later).observe(bar, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  later();
})();
