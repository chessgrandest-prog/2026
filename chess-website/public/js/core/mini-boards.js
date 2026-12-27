(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, F = '\uFE0E';
  const G = {K:'\u265A',Q:'\u265B',R:'\u265C',B:'\u265D',N:'\u265E',P:'\u265F'};
  // each piece: [glyph, x, y, toX, toY, effect]; a lowercase glyph is a dark piece, the board is 4x4
  function mini(list){
    const box = document.createElement('div'); box.className = 'blMini'; box.setAttribute('aria-hidden','true');
    for (const [g, x, y, tx = x, ty = y, fx = ''] of list) {
      const i = document.createElement('i'), up = g.toUpperCase();
      i.textContent = G[up] ? G[up] + F : g; i.style.left = x * 26 + 'px'; i.style.top = y * 26 + 'px';
      if (G[up] && g !== up) i.className = 'k';
      if (g[0] === '#') { i.className = 'dot'; i.style.background = g === '#' ? 'var(--amber)' : g; }
      box.appendChild(i);
      const end = 'translate(' + (tx - x) * 26 + 'px,' + (ty - y) * 26 + 'px)', start = 'translate(0px,0px)';
      const K = fx === 'boom' ? [{opacity:0},{opacity:0,offset:.45},{transform:'scale(2.4)',opacity:.9,offset:.6},{transform:'scale(3)',opacity:0}]
        : fx === 'hide' ? [{opacity:1},{opacity:0,offset:.5},{opacity:1}]
        : fx === 'show' ? [{opacity:0},{opacity:0,offset:.5},{opacity:1,offset:.65},{opacity:1}]
        : fx === 'eaten' ? [{opacity:1},{opacity:1,offset:.55},{opacity:0,offset:.65},{opacity:0}]
        : [{transform:start},{transform:start,offset:.2},{transform:end,offset:.7},{transform:end}];
      if (!calm && (fx || tx !== x || ty !== y)) i.animate(K, {duration:2600, iterations:Infinity, easing:'ease-in-out'}).pause();
    }
    return box;
  }
  window.blMini = mini;   // js/pages.js draws its cards with it too
  const V = [
    [/standard/i, [['P',1,3,1,1],['p',2,0,2,2],['K',3,3],['k',0,0]]],
    [/960/, [['R',0,3,2,3],['N',1,3,3,3],['B',2,3,0,3],['K',3,3,1,3],['p',1,0],['p',2,0]]],
    [/hill/i, [['#e3a83b66',1.5,1.5],['K',0,3,1,2],['k',3,0]]],
    [/three/i, [['Q',0,3,0,0],['k',3,0],['!!!',1.5,2,1.5,1.5,'show']]],
    [/anti/i, [['Q',0,3,2,1],['p',2,1,2,1,'eaten'],['r',0,0],['P',3,3]]],
    [/atomic/i, [['N',0,3,2,2],['p',2,2,2,2,'eaten'],['#ff7a3c',2,2,2,2,'boom']]],
    [/horde/i, [['P',0,3,0,2],['P',1,3,1,2],['P',2,3,2,2],['P',3,3,3,2],['P',1,2,1,1],['P',2,2,2,1],['k',1,0]]],
    [/racing/i, [['K',0,3,0,0],['k',3,3,3,1]]],
    [/crazy/i, [['n',1,0,1,0,'eaten'],['B',3,2,1,0],['N',2,1,2,1,'show']]],
    [/bughouse/i, [['n',0,1,0,1,'eaten'],['R',0,3,0,1],['n',3,1,3,1,'show'],['K',3,3]]],
    [/fog/i, [['N',1,2],['#0b1424ee',0,0,0,0,'hide'],['#0b1424ee',2,0,2,0,'hide'],['q',3,0,3,0,'show'],['#0b1424ee',3,1,3,1,'hide']]],
    [/dice/i, [['\u2680',0,1,0,0],['\u2682',1.5,1,1.5,2],['\u2684',3,1,3,0],['N',1,3,2,1]]],
    [/checkers/i, [['#e5584b',0,3,2,1],['#222b3a',1,2,1,2,'eaten'],['#222b3a',3,0]]],
    [/4|four/i, [['#e5584b',1.5,3,1.5,2],['#4f8fe6',0,1.5,1,1.5],['#e3b23b',1.5,0,1.5,1],['#4cbf6b',3,1.5,2,1.5]]],
    [/fps/i, [['N',0,3],['k',3,0,3,0,'eaten'],['#ffd36b',.4,2.6,3,0],['#ff7a3c',3,0,3,0,'boom']]]
  ];
  document.querySelectorAll('#blVariants .blTiles button').forEach(b => {
    const name = b.childNodes[0].textContent, hit = V.find(v => v[0].test(name)), text = document.createElement('div');
    text.append(...b.childNodes); b.append(mini(hit ? hit[1] : V[0][1]), text);
  });
  const T = [ // same order as the drills
    [['#5aa9e6aa',2,1],['\u261D',0,3,2,1]],
    [['#5aa9e6',1,1],['e4',2,2,2,2,'show']],
    [['#e0e4da',1,1.5,1,1.5,'hide'],['#4a5a72',2,1.5,2,1.5,'show'],['?',1.5,.3]],
    [['#e5584b',0,0,0,0,'hide'],['#e5584b',3,2,3,2,'show'],['#e5584b',1,3,1,3,'hide']],
    [['N',1,3,2,1],['#5aa9e677',2,1]],
    [['R',0,3,0,3,'hide'],['q',2,1,2,1,'hide'],['N',3,2,3,2,'hide']],
    [['K',0,3,1,2],['P',2,2,2,0],['k',3,0]],
    [['P',1,3,1,1],['p',2,0,2,2],['N',3,3,2,1]],
    [['N',1,3,2,1],['#5aa9e677',2,1],['K',3,3]],
    [['P',1,2,1,1],['p',2,1],['?',1.6,.1,1.6,.1,'show']]
  ];
  document.querySelectorAll('#blTrain div button').forEach((b, i) => {
    const text = document.createElement('div'); text.append(...b.childNodes); b.append(mini(T[i] || T[0]), text);
  });
  window.blMiniPlay = b => {
    const run = on => b.getAnimations({subtree:true}).filter(a => a.effect.target !== b && !a.transitionProperty).forEach(a => { if (on) a.play(); else { a.pause(); a.currentTime = 0; } });
    b.addEventListener('mouseenter', () => run(true)); b.addEventListener('focus', () => run(true));
    b.addEventListener('mouseleave', () => run(false)); b.addEventListener('blur', () => run(false));
  };
  document.querySelectorAll('#blVariants .blTiles button,#blTrain div button').forEach(window.blMiniPlay);
  // theme icons
  const I = [[/any/i,'\u25CE'],[/back rank/i,'\u265C'],[/smother/i,'\u265E'],[/bishop mate|boden/i,'\u265D'],[/mate/i,'#'],[/fork/i,'\u2442'],[/pin/i,'\u2316'],[/skewer/i,'\u21A3'],[/discover/i,'\u25D0'],[/double/i,'\u00D72'],[/x-ray/i,'\u29BF'],[/sacrifice/i,'\u2020'],[/promot/i,'\u265B'],[/rook/i,'\u265C'],[/bishop/i,'\u265D'],[/knight/i,'\u265E'],[/queen/i,'\u265B'],[/pawn/i,'\u265F'],[/opening/i,'\u25F4'],[/middle/i,'\u25D1'],[/end/i,'\u265A'],[/castl/i,'\u265C'],[/trap/i,'\u25BD'],[/defen/i,'\u26E8'],[/attack|expos|hanging/i,'\u2694'],[/short|one/i,'1'],[/long/i,'\u221E']];
  document.querySelectorAll('#blThemes .blTiles button').forEach(b => {
    const hit = I.find(x => x[0].test(b.textContent)), ic = document.createElement('b'); ic.setAttribute('aria-hidden','true'); ic.textContent = (hit ? hit[1] : '\u2726') + F; b.prepend(ic);
  });
  // one Start button is enough
  const stage = document.querySelector('.stage');
  const dedupe = () => stage.querySelectorAll('button').forEach(b => b.classList.toggle('blDup', b.textContent.trim() === 'Start'));
  new MutationObserver(dedupe).observe(stage, {childList:true, subtree:true, characterData:true}); dedupe();
})();
