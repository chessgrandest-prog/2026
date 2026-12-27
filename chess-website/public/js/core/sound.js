// ===== sound effects (made in the browser, no files) and confetti =====
const Snd = {
  ctx:null,
  get(){
    if (!S.sound) return null;
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { return null; }
    return this.ctx;
  },
  vol(){ return Math.max(0, Math.min(1, S.volume / 100)); },
  tone(f, d, o){
    o = o || {};
    const c = this.get(); if (!c || !this.vol()) return;
    const t = c.currentTime + (o.at || 0), osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + d);
    const v = Math.max((o.v == null ? .5 : o.v) * this.vol(), .0002);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.a || .005));
    g.gain.exponentialRampToValueAtTime(.0001, t + d);
    osc.connect(g); g.connect(c.destination);
    osc.start(t); osc.stop(t + d + .03);
  },
  noise(d, o){
    o = o || {};
    const c = this.get(); if (!c || !this.vol()) return;
    const t = c.currentTime + (o.at || 0), n = Math.max(1, Math.floor(c.sampleRate * d));
    const buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, o.curve || 3);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.frequency.value = o.freq || 1500; f.Q.value = o.q || 1;
    const g = c.createGain(); g.gain.value = (o.v == null ? .8 : o.v) * this.vol();
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(t);
  },
  move(at){ this.pk().move.call(this, at || 0); },
  capture(at){ this.pk().capture.call(this, at || 0); },
  check(at){ this.pk().check.call(this, at || 0); },
  castle(at){ this.pk().castle.call(this, at || 0); },
  promote(at){ this.pk().promote.call(this, at || 0); },
  mate(at){ this.pk().mate.call(this, at || 0); },
  pk(){ return this.packs[S.soundPack] || this.packs.classic; },
  win(){ [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .22, {type:'triangle', v:.4, at:i * .1})); },
  lose(){ this.tone(330, .3, {to:300, v:.4}); this.tone(262, .45, {to:230, v:.4, at:.2}); },
  draw(){ this.tone(392, .22, {v:.35}); this.tone(330, .3, {v:.35, at:.18}); },
  good(){ this.tone(880, .09, {type:'triangle', v:.3}); this.tone(1318, .14, {type:'triangle', v:.3, at:.07}); },
  bad(){ this.tone(160, .22, {to:100, type:'sawtooth', v:.22}); },
  tick(){ this.tone(880, .07, {type:'triangle', v:.3}); },
  go(){ this.tone(1320, .22, {type:'triangle', v:.35}); },
  forMove(san){
    san = san || '';
    if (/=/.test(san)){ if (/x/.test(san)) this.capture(); else this.move(); this.promote(); }
    else if (/O-O/.test(san)) this.castle();
    else if (/x/.test(san)) this.capture();
    else this.move();
    if (/#/.test(san)) this.mate(); else if (/\+/.test(san)) this.check();
  }
};
Snd.packs = {
  classic:{
    move(at){ this.noise(.05, {freq:900, q:.8, v:.9, at}); this.tone(170, .07, {to:110, v:.55, at}); },
    capture(at){ this.noise(.09, {freq:1400, q:.7, v:1, at}); this.noise(.05, {freq:500, q:.6, v:.8, at:at + .012}); this.tone(130, .1, {to:80, v:.6, at}); },
    check(at){ this.tone(740, .1, {type:'triangle', v:.32, at:at + .04}); this.tone(988, .14, {type:'triangle', v:.28, at:at + .11}); },
    castle(at){ Snd.packs.classic.move.call(this, at); Snd.packs.classic.move.call(this, at + .1); },
    promote(at){ [523, 659, 784].forEach((f, i) => this.tone(f, .1, {type:'triangle', v:.3, at:at + .05 + i * .07})); },
    mate(at){ this.tone(110, .5, {to:55, v:.6, at}); this.noise(.35, {freq:300, q:.5, v:.9, at, curve:2}); }
  },
  wooden:{
    move(at){ this.noise(.035, {freq:600, q:1.4, v:1, at}); this.tone(120, .06, {to:90, type:'triangle', v:.7, at}); },
    capture(at){ this.noise(.07, {freq:450, q:1, v:1, at}); this.noise(.04, {freq:1200, q:.8, v:.7, at:at + .015}); this.tone(90, .12, {to:60, type:'triangle', v:.8, at}); },
    check(at){ this.noise(.03, {freq:900, q:1.2, v:.9, at:at + .05}); this.noise(.03, {freq:900, q:1.2, v:.9, at:at + .15}); this.tone(200, .08, {to:160, type:'triangle', v:.4, at:at + .15}); },
    castle(at){ Snd.packs.wooden.move.call(this, at); this.noise(.035, {freq:800, q:1.4, v:.9, at:at + .12}); this.tone(150, .06, {to:110, type:'triangle', v:.6, at:at + .12}); this.noise(.035, {freq:500, q:1.4, v:.9, at:at + .22}); },
    promote(at){ [392, 523, 659, 784].forEach((f, i) => { this.tone(f, .14, {type:'triangle', v:.35, at:at + .04 + i * .07}); this.noise(.02, {freq:1800, q:1, v:.35, at:at + .04 + i * .07}); }); },
    mate(at){ this.tone(70, .6, {to:45, type:'triangle', v:.8, at}); this.noise(.3, {freq:220, q:.7, v:.9, at, curve:2}); }
  },
  arcade:{
    move(at){ this.tone(440, .05, {type:'square', v:.16, at}); this.tone(330, .05, {type:'square', v:.16, at:at + .05}); },
    capture(at){ this.tone(220, .09, {type:'square', to:110, v:.2, at}); this.noise(.08, {freq:2500, q:.4, v:.5, at}); },
    check(at){ [880, 1175, 880].forEach((f, i) => this.tone(f, .06, {type:'square', v:.16, at:at + .04 + i * .07})); },
    castle(at){ [392, 523, 392, 659].forEach((f, i) => this.tone(f, .05, {type:'square', v:.15, at:at + i * .06})); },
    promote(at){ [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, .07, {type:'square', v:.15, at:at + .04 + i * .06})); },
    mate(at){ this.tone(440, .55, {type:'sawtooth', to:90, v:.3, at}); this.noise(.3, {freq:900, q:.4, v:.6, at, curve:2}); }
  },
  crystal:{
    move(at){ this.tone(880, .12, {v:.25, at}); this.tone(1760, .08, {v:.1, at}); },
    capture(at){ this.tone(523, .18, {v:.3, at}); this.tone(784, .18, {v:.2, at:at + .03}); this.noise(.04, {freq:3000, q:.6, v:.3, at}); },
    check(at){ this.tone(1319, .25, {v:.28, at:at + .03}); this.tone(1568, .3, {v:.22, at:at + .12}); },
    castle(at){ this.tone(660, .14, {v:.25, at}); this.tone(990, .16, {v:.25, at:at + .1}); },
    promote(at){ [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, .22, {v:.25, at:at + .04 + i * .06})); },
    mate(at){ [220, 262, 330].forEach(f => this.tone(f, .8, {v:.3, at})); }
  }
};
window.addEventListener('pointerdown', () => { Snd.get(); }, true);
$('optVol').addEventListener('input', e => { S.volume = +e.target.value; applySettings(); });
$('optTexInt').addEventListener('input', e => { S.texInt = +e.target.value; applySettings(); });
$('optVol').addEventListener('change', () => Snd.move());
$('optPack').addEventListener('change', () => { Snd.move(); Snd.capture(.35); Snd.check(.8); Snd.promote(1.4); });

const Confetti = {
  cv:null, ctx:null, parts:[], raf:0, W:0, H:0, last:0,
  fire(power){
    if (!S.confetti || S.anim === 'off') return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = this.cv || (this.cv = $('confetti'));
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth; this.H = window.innerHeight;
    if (cv.width !== Math.round(this.W * dpr) || cv.height !== Math.round(this.H * dpr)){ cv.width = Math.round(this.W * dpr); cv.height = Math.round(this.H * dpr); }
    this.ctx = cv.getContext('2d'); this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--amber').trim() || '#e3a83b';
    const colors = [accent, '#7bc88f', '#4a90d9', '#f0867f', '#ece9e2', '#c58af9'];
    const n = Math.round(120 * (power || 1));
    for (let i = 0; i < n; i++){
      const left = i % 2 === 0;
      this.parts.push({x:this.W * (left ? .12 : .88), y:this.H * .72, vx:(left ? 1 : -1) * (2 + Math.random() * 7), vy:-(8 + Math.random() * 10),
        g:.28 + Math.random() * .1, w:5 + Math.random() * 6, h:3 + Math.random() * 4, r:Math.random() * 6.28, vr:(Math.random() - .5) * .4,
        c:colors[i % colors.length], age:0, max:2500 + Math.random() * 1300});
    }
    if (!this.raf){ this.last = performance.now(); this.raf = requestAnimationFrame(t => this.tick(t)); }
  },
  tick(t){   // time based, so it lasts about the same on a slow phone as on a fast computer
    const c = this.ctx, keep = [], ms = Math.min(100, Math.max(1, t - this.last)), dt = ms / 16.67;
    this.last = t;
    c.clearRect(0, 0, this.W, this.H);
    for (const p of this.parts){
      p.vy += p.g * dt; p.vx *= Math.pow(.992, dt); p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.age += ms;
      if (p.age >= p.max || p.y > this.H + 20) continue;
      keep.push(p);
      c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.globalAlpha = Math.min(1, (p.max - p.age) / 650);
      c.fillStyle = p.c; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
    }
    this.parts = keep;
    if (keep.length) this.raf = requestAnimationFrame(t2 => this.tick(t2));
    else { this.raf = 0; c.clearRect(0, 0, this.W, this.H); }
  }
};
function endFx(){   // sounds and confetti when a game finishes
  const res = resultTag(), you = (mode === 'cpu' || mode === 'net' || mode === 'li') ? human : null;
  setTimeout(() => {
    if (res === '1/2-1/2') Snd.draw();
    else if (you){ if ((res === '1-0') === (you === 'w')){ Snd.win(); Confetti.fire(1); } else Snd.lose(); }
    else if (res !== '*'){ Snd.win(); Confetti.fire(.8); }
  }, 260);
}

