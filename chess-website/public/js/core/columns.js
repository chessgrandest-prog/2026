(() => {
  const $ = id => document.getElementById(id), html = document.documentElement, app = document.querySelector('.app'), panel = $('panel');
  const set = (id, v) => { const e = $(id); e.value = v; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); };
  const btn = (box, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = label; b.onclick = fn; box.appendChild(b); };
  const board = () => { history.pushState(null, '', '#game'); dispatchEvent(new PopStateEvent('popstate')); };
  // themes
  [...$('theme').options].forEach(o => btn($('blThemes').querySelector('.blTiles'), o.text, () => { window.blGo('puzzle'); set('theme', o.value); if ($('puzKind').value !== 'classic') set('puzKind', 'classic'); }));
  $('blThBack').onclick = () => window.blGo('puzzles');
  // variants page
  const HELP = [[/standard/i,'The classic. No surprises except yours.'],[/960/,'Shuffled back rank, so your opening prep is useless.'],[/hill/i,'March your king to the center to win.'],[/three|3.?check/i,'Give three checks and it is over.'],[/anti/i,'Lose all your pieces to win. Finally, your talent.'],[/atomic/i,'Every capture explodes.'],[/horde/i,'A wall of pawns against a normal army.'],[/racing/i,'Race your king to the far side. No checks.'],[/crazy/i,'Captured pieces come back on your side.'],[/fog/i,'You only see what your pieces can see.'],[/dice/i,'Three rolls decide which pieces move.'],[/checkers/i,'Not chess at all, and proud of it.'],[/4|four/i,'Four armies, one board, zero friends.']];
  $('blVarBack').onclick = () => window.blBoard();
  const vb = $('blVariants').querySelector('.blTiles'), card = (name, text, fn) => btn(vb, name + '<span>' + text + '</span>', fn);
  [...$('variant').options].slice(1).forEach(o => card(o.text, (HELP.find(h => h[0].test(o.text)) || [0,''])[1], () => { board(); set('variant', o.value); }));
  card('Bughouse', 'Two against two. What you capture, your partner drops.', () => window.blGo('bughouse'));
  // columns
  const L = document.createElement('aside'), R = document.createElement('aside'); L.id = 'blL'; R.id = 'blR'; L.className = R.className = 'panel'; app.append(L, R);
  const home = [...panel.children];
  const LEFT = {li:[], cpu:['#setupCard','.net','#chatBox'], two:['#setupCard'], online:['#setupCard','.net','#chatBox'], puz:['#setupCard','#puzWrap'], train:['#trainWrap'], ana:['#anaBottom','#opening','#revBox'], edit:['#edWrap']};
  let busy = false;
  window.blArrange = () => {
    if (busy) return; busy = true;
    const on = matchMedia('(min-width:961px)').matches && html.dataset.ui === 'modern' && !html.classList.contains('focus');
    const one = on && matchMedia('(max-width:1240px)').matches;   // a small window: everything in one column, so the board gets the rest
    const want = LEFT[mode] || LEFT.cpu, focused = document.activeElement;
    for (const el of home) {
      if (el.matches('.head,#modeTabs,#drawerBtn,#mode')) continue;
      const dest = !on ? panel : one ? R : want.some(q => el.matches(q)) ? L : R;
      dest.appendChild(el);
    }
    if (focused !== document.activeElement && app.contains(focused)) focused.focus({preventScroll:true});   // moving an element takes the focus off it
    html.classList.toggle('blcols', on); html.classList.toggle('blone', one);
    dispatchEvent(new Event('blmoved'));
    busy = false;
  };
  new MutationObserver(() => window.blArrange()).observe($('modeTabs'), {subtree:true, attributes:true});
  new MutationObserver(() => { if (html.classList.contains('blcols') === html.classList.contains('focus')) window.blArrange(); }).observe(html, {attributes:true});
  addEventListener('resize', () => window.blArrange());
  window.blArrange();
  if (['#play','#themes','#variants','#profile'].includes(location.hash)) dispatchEvent(new PopStateEvent('popstate'));
})();
