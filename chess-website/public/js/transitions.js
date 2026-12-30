// A quick fade when the page changes. It only watches which page is showing, so the pages know nothing about it.
// Switch: Settings, Screen, "Fade between pages". "Keep the pages still" and the system's reduced motion turn it off too.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), html = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)');
  const PAGES = ['settings', 'lookup', 'home', 'blTrain', 'blLobby', 'blThemes', 'blVariants', 'blProfile', 'pgPuzzles', 'pgEndgames', 'pgOpenings', 'pgTours', 'pgSlow', 'pgFights', 'pgWinning', 'pgKnight', 'pgSpeed', 'pgOnTime', 'pgRules', 'pgNow', 'pgQuiz', 'pgLine', 'pgParty', 'pgDraw', 'pgBuild'];   // settings and lookup lie over the others
  const app = document.querySelector('.app');
  const BOARD = { two: 'play', net: 'play', cpu: 'play' };

  function now() {   // [name, element] of the page on the screen
    const id = PAGES.find(p => $(p) && !$(p).hidden);
    if (!id) return ['board ' + (BOARD[mode] || mode), app];
    return id === 'pgPuzzles' ? [location.hash, $(id).querySelector('.pgBody'), $(id)] : [id, $(id)];   // its tabs are pages too
  }
  let [last, , root] = now(), run = null;
  function look() {
    const [name, part, whole] = now();
    if (name === last) return;
    const el = whole && whole === root ? part : whole || part;   // only the tab when the page around it stays
    last = name; root = whole;
    run?.cancel(); run = null;
    if (!S.pageFade || S.calm || still.matches || !el.animate) return;
    // The board only fades. Moving it would throw off a piece that is being dragged.
    run = el.animate(el === app ? { opacity: [0, 1] } : { opacity: [0, 1], transform: ['translateY(10px)', 'none'] }, { duration: 170, easing: 'ease-out' });
  }
  const watch = new MutationObserver(look);
  watch.observe(html, { attributes: true, attributeFilter: ['class'] });
  watch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  const pages = () => { for (const p of PAGES) if ($(p)) watch.observe($(p), { attributes: true, attributeFilter: ['hidden'] }); };
  pages(); document.addEventListener('bl:pack', pages);   // some pages are made later (js/lazy.js)
  watch.observe($('pgPuzzles').querySelector('.pgBody'), { childList: true });
})();
