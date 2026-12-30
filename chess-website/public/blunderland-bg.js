// Blunderland backgrounds. Uses the effect and sliders chosen on the main site.
(() => {
  // ----- backgrounds -----
  const DEF = {type:'theme', amount:40, speed:35, size:40, glow:60, dim:45, blur:0};
  let o = {...DEF}, img = '';
  try { o = {...DEF, ...JSON.parse(localStorage.getItem('blunderland.bg') || '{}')}; img = localStorage.getItem('blunderland.bgimg') || ''; } catch (e) {}
  const save = () => { try { localStorage.setItem('blunderland.bg', JSON.stringify(o)); } catch (e) {} };
  const c = document.getElementById('blBg'), x = c.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const pic = new Image(); if (img) pic.src = img; pic.onload = () => draw(0);
  let W, H, dens = 1, P = [], bolt = null, next = 2, last = 0;
  const R = Math.random;
  const fxNow = () => { if (o.type !== 'theme') return o.type; try { return localStorage.getItem('blunderland.bgfx') || 'snow'; } catch (e) { return 'snow'; } };   // the theme's effect, noted by the main page
  function reset(){
    W = c.width = innerWidth; H = c.height = innerHeight; bolt = null;
    const n = fxNow() === 'aurora' ? 3 + Math.round(o.amount / 20) : Math.round((20 + o.amount * 3) * (dens = Math.min(1, Math.max(.35, W * H / 1e6))));   // fewer on a small screen, so text stays readable
    P = Array.from({length:n}, () => ({x:R()*W, y:R()*H, r:.4 + R(), p:R()*7}));
    draw(0);
  }
  function dot(p, col, r){ x.fillStyle = col; x.shadowColor = col; x.shadowBlur = o.glow / 5; x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.fill(); }
  const tint = (k, d) => (window.blTint && blTint[k]) || d;
  function draw(dt){
    x.clearRect(0,0,W,H); x.shadowBlur = 0; x.globalAlpha = 1;
    const t = performance.now() / 1000, v = o.speed * dt, k = .5 + o.size / 25;
    if (fxNow() === 'custom' && pic.width) {
      const m = Math.max(W / pic.width, H / pic.height);
      x.filter = 'blur(' + o.blur / 5 + 'px)'; x.drawImage(pic, (W - pic.width*m)/2, (H - pic.height*m)/2, pic.width*m, pic.height*m); x.filter = 'none';
      x.fillStyle = 'rgba(0,0,0,' + o.dim / 100 + ')'; x.fillRect(0,0,W,H);
    }
    if (fxNow() === 'snow' || fxNow() === 'embers') for (const p of P) {
      const up = fxNow() === 'embers' ? -1 : 1;
      p.y = (p.y + up * v * p.r * 2 + H) % H; p.x = (p.x + Math.sin(t + p.p) * dt * 15 + W) % W;
      dot(p, up > 0 ? '#eaf6ff' : '#ff9a3c', p.r * k);
    }
    if (fxNow() === 'rain') { x.strokeStyle = '#9cc4ff'; x.shadowColor = '#9cc4ff'; x.shadowBlur = o.glow / 8; x.lineWidth = k * .5; x.globalAlpha = .6;
      for (const p of P) { p.y = (p.y + v * 14 * p.r) % (H + 40); x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - 2, p.y - 8 * k * p.r); x.stroke(); } }
    if (fxNow() === 'code') { const M = ['e4','Nf3','O-O','??','!!','Qh5','Bxf7+','#','d5','Rxe8'], fs = 9 + o.size / 6;
      x.font = fs + 'px monospace';
      P.slice(0, P.length >> 1).forEach((p, i) => { p.y = (p.y + v * 3 * p.r) % (H + fs * 6);
        for (let j = 0; j < 5; j++) { const m = M[(i + j) % M.length]; x.globalAlpha = (1 - j / 5) * .55; x.fillStyle = x.shadowColor = m === '??' ? '#ff6b6b' : '#6dffb0'; x.shadowBlur = o.glow / 8; x.fillText(m, p.x, p.y - j * fs * 1.2); } }); }
    if (fxNow() === 'flies') for (const p of P) { p.p += dt * (R() - .5) * 6; p.x = (p.x + Math.cos(p.p) * v * .8 + W) % W; p.y = (p.y + Math.sin(p.p) * v * .8 + H) % H;
      x.globalAlpha = .3 + .7 * Math.abs(Math.sin(t * 1.5 + p.r * 9)); dot(p, '#e8ff7a', p.r * k); }
    if (fxNow() === 'bubbles') { x.strokeStyle = '#a8e4ff'; x.shadowColor = '#a8e4ff'; x.shadowBlur = o.glow / 6; x.globalAlpha = .55; x.lineWidth = 1.2;
      for (const p of P) { const r = p.r * k * 4; p.y -= v * p.r * 1.5; if (p.y < -r) p.y = H + r; x.beginPath(); x.arc(p.x + Math.sin(t + p.p) * 8, p.y, r, 0, 7); x.stroke(); } }
    if (fxNow() === 'meteors') P.slice(0, 3 + o.amount / 8 | 0).forEach(p => { p.x -= v * 8 * p.r; p.y += v * 4 * p.r;
      if (p.y > H + 100 || p.x < -200) { p.x = R() * W * 1.5; p.y = -R() * H; }
      const L = 40 + o.size * 2, g = x.createLinearGradient(p.x, p.y, p.x + L, p.y - L / 2); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(120,180,255,0)');
      x.strokeStyle = g; x.shadowColor = '#8fc4ff'; x.shadowBlur = o.glow / 4; x.lineWidth = k; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x + L, p.y - L / 2); x.stroke(); });
    if (fxNow() === 'stars') for (const p of P) { x.globalAlpha = .35 + .65 * Math.abs(Math.sin(t * o.speed / 40 + p.p)); dot(p, '#fff6d8', p.r * k * .6); }
    if (fxNow() === 'ghosts') P.slice(0, 4 + o.amount / 5 | 0).forEach(p => {   // slow, see-through, and judging your endgame
      const r = (8 + p.r * 9) * k * .7, w = Math.sin(t * .8 + p.p);
      p.y -= v * p.r * .5; p.x = (p.x + w * dt * 12 + W) % W; if (p.y < -r * 3) p.y = H + r * 3;
      x.globalAlpha = .1 + .16 * Math.abs(Math.sin(t * .4 + p.p)); x.fillStyle = x.shadowColor = tint('ghost', '#dcefe0'); x.shadowBlur = o.glow / 3;
      x.beginPath(); x.arc(p.x, p.y, r, Math.PI, 0); x.lineTo(p.x + r, p.y + r * 1.5);
      for (let i = 0; i < 3; i++){ const q = p.x + r - (i + .5) * r * 2 / 3; x.quadraticCurveTo(q + r / 6, p.y + r * (1.15 + w * .1), q, p.y + r * 1.15); x.quadraticCurveTo(q - r / 6, p.y + r * (1.15 - w * .1), q - r / 3, p.y + r * 1.5); }
      x.closePath(); x.moveTo(p.x - r * .15, p.y); x.arc(p.x - r * .35, p.y, r * .2, 0, 7); x.moveTo(p.x + r * .55, p.y); x.arc(p.x + r * .35, p.y, r * .2, 0, 7); x.fill('evenodd'); });
    if (fxNow() === 'petals') for (const p of P) { p.y = (p.y + v * p.r * 1.4 + 20) % (H + 40) - 20; p.x = (p.x + (Math.sin(t + p.p) * 18 + 8) * dt + W) % W;
      x.globalAlpha = .75; x.fillStyle = x.shadowColor = tint('petal', p.r > .9 ? '#f59ac0' : '#ffb9d3'); x.shadowBlur = o.glow / 12;
      x.beginPath(); x.ellipse(p.x, p.y, p.r * k * 2.6, p.r * k * 1.4 * (.35 + .65 * Math.abs(Math.sin(t * .9 + p.p * 2))), t * .5 + p.p, 0, 7); x.fill(); }
    if (fxNow() === 'clouds') P.slice(0, 3 + o.amount / 10 | 0).forEach(p => {   // big and soft, crossing the sky at their own pace
      const r = (60 + p.r * 90) * k * .7, m = r * 2.6; p.x += v * p.r * .5; if (p.x > W + m) { p.x = -m; p.y = R() * H; }
      for (const [a, b, q] of [[0, 0, 1], [-.95, .18, .7], [.95, .14, .75], [.35, -.3, .7]]) { const cx = p.x + a * r, cy = p.y + b * r, g = x.createRadialGradient(cx, cy, 0, cx, cy, q * r), col = tint('soft', '#c9d8ec');
        g.addColorStop(0, col + Math.round(18 + o.glow * .3).toString(16).padStart(2, '0')); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); } });
    if (fxNow() === 'fallen') { x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = x.shadowColor = tint('soft', '#c9d8ec'); x.shadowBlur = o.glow / 12;   // captured pieces, sinking slowly
      P.slice(0, (6 + o.amount / 3) * dens | 0).forEach((p, i) => { const s = (16 + p.r * 16) * k * .75; p.y += v * p.r * .7; if (p.y > H + s) { p.y = -s; p.x = R() * W; }
        x.save(); x.globalAlpha = .07 + p.r * .08; x.translate(p.x + Math.sin(t * .3 + p.p) * 12, p.y); x.rotate(Math.sin(t * .2 + p.p) * .6 + p.p); x.font = s + 'px serif'; x.fillText('\u265F\u265E\u265D\u265C\u265F\u265B'[i % 6] + '\uFE0E', 0, 0); x.restore(); }); }
    if (fxNow() === 'squares') P.slice(0, (6 + o.amount / 3) * dens | 0).forEach((p, i) => { const s = (14 + p.r * 26) * k * .75;   // loose board squares, floating up
      p.y -= v * p.r * .6; if (p.y < -s) { p.y = H + s; p.x = R() * W; }
      x.save(); x.globalAlpha = (.07 + p.r * .07) * (i % 2 ? .45 : 1); x.fillStyle = x.shadowColor = i % 2 ? tint('sqL', '#dfe6ee') : tint('sqD', '#6f8fb0'); x.shadowBlur = o.glow / 6;
      x.translate(p.x, p.y); x.rotate(Math.sin(t * .15 + p.p) * .8 + p.p); x.fillRect(-s / 2, -s / 2, s, s); x.restore(); });
    if (fxNow() === 'aurora') P.forEach((p, i) => {
      const cx = p.x + Math.sin(t * o.speed / 120 + p.p) * W * .2, cy = H * .25 + Math.cos(t * o.speed / 150 + p.p) * H * .2, r = 150 + o.size * 5;
      const hue = 150 + (i * 47) % 140, g = x.createRadialGradient(cx,cy,0,cx,cy,r);
      g.addColorStop(0, 'hsla(' + hue + ',90%,60%,' + (.08 + o.glow / 400) + ')'); g.addColorStop(1, 'hsla(' + hue + ',90%,60%,0)');
      x.fillStyle = g; x.fillRect(cx-r, cy-r, r*2, r*2);
    });
    if (fxNow() === 'lightning' && !calm.matches) {
      next -= dt;
      if (next <= 0) {
        const make = (px, py, len) => { const a = [[px,py]]; while (py < len) { px += (R() - .5) * 70; py += 15 + R() * 35; a.push([px,py]); } return a; };
        const main = make(R() * W, 0, H * (.5 + R() * .5)), from = main[main.length >> 1];
        bolt = {paths:[main, make(from[0], from[1], from[1] + H * .2)], life:1};
        next = 2.5 + (100 - o.amount) / 15 + R() * 2;   // never faster than every 2.5 s
      }
      if (bolt) {
        x.fillStyle = 'rgba(150,180,255,' + bolt.life * o.glow / 900 + ')'; x.fillRect(0,0,W,H);
        x.strokeStyle = '#dbe7ff'; x.shadowColor = '#7fa8ff'; x.shadowBlur = o.glow / 3; x.globalAlpha = bolt.life;
        bolt.paths.forEach((a, i) => { x.lineWidth = k * (i ? .6 : 1.4); x.beginPath(); a.forEach(([px,py], j) => j ? x.lineTo(px,py) : x.moveTo(px,py)); x.stroke(); });
        bolt.life -= dt * (.6 + o.speed / 40); if (bolt.life <= 0) bolt = null;
      }
    }
    x.globalAlpha = 1;
  }
  function loop(now){ const dt = Math.min(.05, (now - last) / 1000); last = now; if (!document.hidden && !c.hidden && document.getElementById('duel')?.hidden !== false && !calm.matches && fxNow() !== 'custom' && fxNow() !== 'none') draw(dt); requestAnimationFrame(loop); }
  addEventListener('resize', reset);

  reset(); requestAnimationFrame(loop);
})();

// unofficial per-mode ratings, kept in this browser
window.blResult = (cat, score, opp = 1500) => {
  try {
    const all = JSON.parse(localStorage.getItem('blunderland.ratings') || '{}'), h = all[cat] || (all[cat] = []);
    const r = h.length ? h[h.length - 1] : 1500, k = h.length < 20 ? 40 : 24;
    h.push(Math.max(100, Math.round(r + k * (score - 1 / (1 + Math.pow(10, (opp - r) / 400))))));
    if (h.length > 200) h.shift();
    localStorage.setItem('blunderland.ratings', JSON.stringify(all));
  } catch (e) {}
};
window.blPoint = (cat, value) => {
  try { const all = JSON.parse(localStorage.getItem('blunderland.ratings') || '{}'); (all[cat] = all[cat] || []).push(value); all[cat] = all[cat].slice(-200); localStorage.setItem('blunderland.ratings', JSON.stringify(all)); } catch (e) {}
};
