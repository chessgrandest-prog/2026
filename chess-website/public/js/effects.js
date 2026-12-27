// The effects on the board: checkmate, captures, check, promotion, and blunders in a game review.
// Everybody sees the effects they picked themselves. Nothing about them is sent to the other player.
//
// One canvas over the page draws the light, fire and smoke. It only exists while something is playing.
// Pieces that fly, fall or melt are copies of the real one, moved by the browser. The real piece is hidden meanwhile and always comes back.
// To add a checkmate effect: a function in MATE, a name in MATES, and its key at fxMate in js/more-settings-keys.js.
const blFx = (() => {
  'use strict';
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), part = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const MATES = [['boom', 'Explosion'], ['pieces', 'King falls to pieces'], ['bolt', 'Lightning strike'], ['hole', 'Black hole'], ['ufo', 'Alien abduction'], ['meteor', 'Meteor'], ['burn', 'Up in flames'],
    ['ice', 'Frozen solid'], ['fall', 'King falls over'], ['works', 'Fireworks'], ['shatter', 'Board cracks'], ['zoom', 'Slow zoom'], ['shake', 'Screen shake']];
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ----- where it happens: the real board, or the sample board in Settings -----
  function place(root, i) {
    const sq = () => root.querySelector('.sq[data-i="' + i + '"]') || (root === boardEl ? null : root.children[i]);
    const el = sq(); if (!el) return null;
    const r = el.getBoundingClientRect(), b = root.getBoundingClientRect(); if (!r.width) return null;
    return { root, i, b, sz: r.width, x: r.left + r.width / 2, y: r.top + r.height / 2, pc: () => sq()?.querySelector('.pc:not(.fadeGhost)') };
  }
  function seen(at) {   // not while another page or a window covers the board
    if (document.hidden) return false;
    return [[at.x, at.y], [at.b.left + at.b.width / 2, at.b.top + at.b.height / 2]].some(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && at.root.contains(e); });
  }

  // ----- the canvas -----
  let cv = null, c = null, W = 0, H = 0, raf = 0, last = 0, slow = 0, runs = [];
  const weak = (navigator.hardwareConcurrency || 8) <= 4 ? .65 : 1;
  const many = n => Math.max(1, Math.round(n * weak * (slow > 12 ? .5 : 1)));   // fewer sparks on a computer that can't keep up
  function size() {
    W = innerWidth; H = innerHeight;
    const k = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2.6e6 / (W * H)));
    cv.width = Math.round(W * k); cv.height = Math.round(H * k); c = cv.getContext('2d'); c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  }
  const glows = {};
  function glow(col) {   // a soft round light, drawn once for each color
    if (glows[col]) return glows[col];
    const g = document.createElement('canvas'), x = g.getContext('2d'); g.width = g.height = 64;
    const f = x.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, col); f.addColorStop(.35, col + 'aa'); f.addColorStop(1, col + '00');
    x.fillStyle = f; x.fillRect(0, 0, 64, 64); return glows[col] = g;
  }
  const light = (col, x, y, r, a = 1) => { if (r > 0 && a > 0) { c.globalAlpha = Math.min(1, a); c.drawImage(glow(col), x - r, y - r, r * 2, r * 2); } };
  const add = on => { c.globalCompositeOperation = on ? 'lighter' : 'source-over'; };
  function ring(x, y, r, w, col, a) { if (a <= 0 || r <= 0) return; c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = Math.max(.5, w); c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  function shade(b, col, a) { if (a > 0) { c.globalAlpha = a; c.fillStyle = col; c.fillRect(b.left, b.top, b.width, b.height); } }

  // a run is one effect that is playing: {t: seconds so far, dur, draw(t), bits: its particles}
  function run(at, dur, make, mate) {
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'fxCanvas'; cv.setAttribute('aria-hidden', 'true'); }
    if (!cv.isConnected) { document.body.append(cv); size(); }
    const o = { at, dur, mate, t0: performance.now(), t: 0, bits: [], els: [], anims: [], hidden: null, marks: new Set() };
    o.draw = make(o) || (() => {}); runs.push(o);
    o.timer = setTimeout(() => stop(o), dur * 1000 + 400);   // also when the tab is in the background
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    return o;
  }
  function stop(o) {
    if (!runs.includes(o)) return;
    runs = runs.filter(x => x !== o); clearTimeout(o.timer);
    for (const a of o.anims) a.cancel(); for (const e of o.els) e.remove();
    if (o.hidden) { const p = o.at.pc(); if (p) { p.style.visibility = ''; if (o.back !== false) p.animate([{ opacity: 0 }, { opacity: 1 }], 260); } }
    if (!runs.length) { cancelAnimationFrame(raf); raf = 0; cv.remove(); }
  }
  function frame(now) {
    const gap = now - last, dt = Math.min(.05, gap / 1000); last = now; raf = requestAnimationFrame(frame);
    if (gap > 34) slow++;
    add(false); c.globalAlpha = 1; c.clearRect(0, 0, W, H);
    for (const o of [...runs]) {
      o.t = (now - o.t0) / 1000; if (o.t >= o.dur) { stop(o); continue; }
      if (o.hidden) { const p = o.at.pc(); if (p) p.style.visibility = 'hidden'; }   // the board may have been drawn again
      try { c.save(); o.draw(Math.max(0, o.t), dt); bits(o, dt); } catch (e) { stop(o); } finally { c.restore(); }
    }
  }
  const once = (o, name, when, fn) => { if (o.t >= when && !o.marks.has(name)) { o.marks.add(name); fn(); } };

  // ----- particles -----
  // {x, y, vx, vy, g: gravity, drag, life, r: size, grow, col, kind: glow, dot, smoke, chip or streak}
  function spray(o, n, f) { for (let i = 0, k = many(n); i < k; i++) o.bits.push({ age: 0, life: .8, g: 0, drag: 0, grow: 0, r: 4, a: 1, rot: rnd(0, TAU), vr: rnd(-8, 8), kind: 'glow', ...f(i / k) }); }
  const out = (at, a, v) => ({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v });
  function bits(o, dt) {
    for (const p of o.bits) {
      p.age += dt; const slowBy = Math.exp(-p.drag * dt); p.vx *= slowBy; p.vy = p.vy * slowBy + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.grow * dt; p.rot += p.vr * dt;
    }
    o.bits = o.bits.filter(p => p.age < p.life && p.r > 0);
    for (const kind of ['smoke', 'chip', 'dot', 'streak', 'glow']) {
      add(kind === 'glow' || kind === 'streak');
      for (const p of o.bits) {
        if (p.kind !== kind || p.age < 0) continue;
        const left = 1 - p.age / p.life, a = p.a * (kind === 'smoke' ? Math.min(1, p.age * 8) * left : Math.min(1, left * 1.8));
        if (kind === 'glow' || kind === 'smoke') light(p.col, p.x, p.y, p.r, a);
        else if (kind === 'streak') { c.globalAlpha = a; c.strokeStyle = p.col; c.lineWidth = p.r; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .045, p.y - p.vy * .045); c.stroke(); }
        else { c.save(); c.globalAlpha = a; c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.col; if (kind === 'dot') { c.beginPath(); c.arc(0, 0, p.r, 0, TAU); c.fill(); } else c.fillRect(-p.r / 2, -p.r * .35, p.r, p.r * .7); c.restore(); }
      }
    }
    add(false);
  }

  // ----- copies of a piece -----
  function copy(o, real, clip, box = o.at) {
    const w = document.createElement('div'), p = real.cloneNode(true); w.className = 'fxPiece'; p.classList.remove('kshake', 'fadeGhost');
    for (const k of ['visibility', 'opacity', 'transform', 'transition', 'zIndex']) p.style[k] = '';   // its colors stay
    p.style.fontSize = box.sz * .8 + 'px'; Object.assign(w.style, { left: box.x - box.sz / 2 + 'px', top: box.y - box.sz / 2 + 'px', width: box.sz + 'px', height: box.sz + 'px' });
    if (clip) p.style.clipPath = clip;
    w.append(p); document.body.append(w); o.els.push(w); return w;
  }
  function king(o, clip) { const p = o.at.pc(); if (!p) return document.createElement('div'); const w = copy(o, p, clip); o.hidden = true; p.style.visibility = 'hidden'; return w; }
  const move = (o, el, keys, ms, opt) => { const a = el.animate(keys, { duration: ms, fill: 'both', ...opt }); o.anims.push(a); return a; };
  function shards(o, real, box, power, up, delay = 0) {   // cuts the piece into triangles around a point and throws them
    const mx = rnd(42, 58), my = rnd(45, 65), n = 9, edge = [], sz = box.sz;
    for (let k = 0; k < n; k++) { const a = (k + rnd(-.25, .25)) / n * TAU, q = 71 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); edge.push([mx + Math.cos(a) * q, my + Math.sin(a) * q, a]); }
    for (let k = 0; k < n; k++) {
      const [x1, y1, a1] = edge[k], [x2, y2] = edge[(k + 1) % n], m = rnd(.3, .45), mid = (p, q) => mx + (p - mx) * m, midY = q => my + (q - my) * m, a = a1 + TAU / n / 2;
      const inner = `polygon(${mx}% ${my}%,${mid(x1)}% ${midY(y1)}%,${mid(x2)}% ${midY(y2)}%)`, outer = `polygon(${mid(x1)}% ${midY(y1)}%,${x1}% ${y1}%,${x2}% ${y2}%,${mid(x2)}% ${midY(y2)}%)`;
      for (const [clip, far] of [[inner, .7], [outer, 1]]) {
        const w = copy(o, real, clip, box), vx = Math.cos(a) * power * far * rnd(.6, 1.2), vy = Math.sin(a) * power * far * rnd(.6, 1.1) - up * rnd(.7, 1.3), spin = rnd(-520, 520), T = 1.15, keys = [];
        w.style.transformOrigin = `${mx + Math.cos(a) * 22 * far}% ${my + Math.sin(a) * 22 * far}%`;
        for (let s = 0; s <= 8; s++) { const t = s / 8 * T; keys.push({ transform: `translate(${(vx * t * sz).toFixed(1)}px,${((vy * t + 4.5 * t * t) * sz).toFixed(1)}px) rotate(${(spin * t).toFixed(0)}deg)`, opacity: s < 6 ? 1 : (8 - s) / 2 }); }
        move(o, w, keys, T * 1000, { delay });
      }
    }
  }
  const rattle = (o, px, ms) => move(o, o.at.root, [0, -1, .9, -.7, .5, -.35, .2, 0].map((k, i) => ({ transform: `translate(${k * px}px,${(i % 2 ? .6 : -.5) * k * px}px)` })), ms, { fill: 'none' });
  function neighbors(o, f) {   // the other pieces feel it too. f(dx, dy, distance in squares) gives the keys of their movement
    const { root, sz, x, y, i } = o.at;
    [...root.querySelectorAll('.sq')].forEach((s, k) => {
      if ((s.dataset.i || k) == i) return; const p = s.querySelector('.pc'); if (!p) return;
      const r = s.getBoundingClientRect(), dx = (r.left + r.width / 2 - x) / sz, dy = (r.top + r.height / 2 - y) / sz, d = Math.hypot(dx, dy), v = f(dx / d, dy / d, d);
      if (v) move(o, p, v.keys, v.ms, { fill: 'none', delay: v.delay || 0, easing: 'ease-out' });
    });
  }
  const FIRE = ['#fff1b0', '#ffc24a', '#ff8a2a', '#ff5a1f', '#e8341c'];
  function blast(o, k, big = 1) {   // fire, sparks, smoke and a bump for everybody around
    const { sz, x, y } = o.at, at = o.at;
    spray(o, 60 * big, () => ({ ...out(at, rnd(0, TAU), sz * rnd(1, 7) * k), drag: 3.2, life: rnd(.35, .9), r: sz * rnd(.18, .5) * k, grow: -sz * .22, col: pick(FIRE) }));
    spray(o, 34 * big, () => ({ ...out(at, rnd(0, TAU), sz * rnd(5, 12) * k), drag: 1.6, g: sz * 7, life: rnd(.5, 1.1), r: Math.max(1.5, sz * .035), col: pick(FIRE), kind: 'streak' }));
    spray(o, 16 * big, () => ({ ...out(at, rnd(0, TAU), sz * rnd(.4, 2.2) * k), drag: 1.6, g: -sz * .7, life: rnd(.9, 1.7), r: sz * rnd(.35, .6) * k, grow: sz * .55, a: .5, age: -rnd(0, .15), col: pick(['#2b2725', '#3a3431', '#4a423d']), kind: 'smoke' }));
    rattle(o, sz * .16 * k, 520);
    neighbors(o, (dx, dy, d) => { const p = sz * .55 * k / (d * .9); return p < 1.5 ? null : { ms: 520, delay: d * 28, keys: [{ transform: 'none' }, { transform: `translate(${dx * p}px,${dy * p - p * .4}px) rotate(${dx * p * .5}deg)`, offset: .25 }, { transform: 'none' }] }; });
    const t0 = o.t; return t => { const s = t - t0; if (s < 0) return; shade(at.b, '#ffffff', .55 * (1 - part(s, 0, .16))); add(true); light('#fff1b0', x, y, sz * 2.4 * k * ease(part(s, 0, .12)), 1 - part(s, .08, .5)); light('#ff8a2a', x, y, sz * 4 * k, .7 * (1 - part(s, 0, .7))); add(false);
      ring(x, y, sz * 5.5 * k * (1 - Math.pow(1 - part(s, 0, .7), 3)), sz * .16 * (1 - part(s, 0, .7)), '#ffe2b0', .85 * (1 - part(s, .1, .7))); };
  }
  const scorch = (o, a) => { const { x, y, sz } = o.at; light('#120c0a', x, y, sz * .8, a); };
  function zigzag(x1, y1, x2, y2, rough) { let p = [[x1, y1], [x2, y2]]; for (let k = 0; k < 6; k++, rough /= 2) p = p.flatMap((a, i) => i ? [[(a[0] + p[i - 1][0]) / 2 + rnd(-rough, rough), (a[1] + p[i - 1][1]) / 2 + rnd(-rough, rough) * .3], a] : [a]); return p; }
  function trace(p, w, col, a) { c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }
  function crackLines(at, n, len) {   // broken lines from the middle, kept on the board
    return Array.from({ length: n }, (_, k) => { let a = k / n * TAU + rnd(-.2, .2), x = at.x, y = at.y; const p = [[x, y]]; for (let j = 0; j < 7; j++) { a += rnd(-.4, .4); x += Math.cos(a) * len / 7; y += Math.sin(a) * len / 7; p.push([x, y]); } return p; });
  }
  function drawCracks(at, lines, q, a, col) {
    if (a <= 0) return; c.save(); c.beginPath(); c.rect(at.b.left, at.b.top, at.b.width, at.b.height); c.clip();
    for (const l of lines) { const n = Math.max(2, Math.ceil(l.length * q)); trace(l.slice(0, n), Math.max(2.5, at.sz * .06), '#000000', a * .45); trace(l.slice(0, n), Math.max(1.2, at.sz * .025), col, a); }
    c.restore();
  }

  // ----- sounds, made in the browser like the others -----
  const say = {
    boom(at = 0, v = 1) { Snd.noise(1.1, { filter: 'lowpass', freq: 420, q: .6, v: 1.1 * v, curve: 2.4, at }); Snd.noise(.16, { filter: 'highpass', freq: 1200, v: .5 * v, at }); Snd.tone(95, .7, { to: 32, v: .8 * v, at }); },
    crack(at = 0) { Snd.noise(.12, { freq: 2600, q: .8, v: .8, at }); [1900, 2500, 3300].forEach((f, i) => Snd.tone(f, .12, { type: 'triangle', v: .1, at: at + .03 + i * .045 })); },
    whoosh(at = 0, d = .6) { Snd.noise(d, { freq: 700, q: .7, v: .5, curve: 1, at }); }
  };
  const loud = fn => { if (S.fxSnd && S.sndCheck) try { fn(); } catch (e) {} };

  // ----- checkmate -----
  // [length in seconds, the effect]. The effect sets things up and gives back what to draw at second t.
  const MATE = {
    boom: [2, o => {
      const real = o.at.pc(); if (real) { shards(o, real, o.at, 5.5, 3); king(o).remove(); }
      const b = blast(o, 1); loud(() => say.boom()); return t => { scorch(o, .8 * (1 - part(t, 1.2, 2))); b(t); };
    }],
    pieces: [2.1, o => {
      const k = king(o), { sz, x, y } = o.at, lines = crackLines({ ...o.at }, 6, sz * .42); loud(() => { say.crack(.05); say.crack(.3); say.crack(.55); });
      move(o, k, Array.from({ length: 13 }, (_, i) => ({ transform: i === 12 ? 'none' : `translate(${(i % 2 ? 1 : -1) * i * sz * .005}px,0)` })), 560);
      return t => {
        if (t < .56) for (const l of lines) trace(l.slice(0, Math.max(2, Math.ceil(l.length * part(t, 0, .5)))), Math.max(1.2, sz * .03), '#ffffff', .95);
        once(o, 'go', .56, () => { const p = o.at.pc(); k.remove(); if (p) shards(o, p, o.at, 2.4, 2.6); rattle(o, sz * .06, 300);
          spray(o, 26, () => ({ ...out(o.at, rnd(0, TAU), sz * rnd(1, 4)), g: sz * 9, life: rnd(.5, 1), r: sz * rnd(.04, .1), col: pick(['#e9e6df', '#b9b4aa', '#6d6a66']), kind: 'chip' }));
          spray(o, 10, () => ({ ...out({ x, y: y + sz * .3 }, rnd(0, TAU), sz * rnd(.3, 1.4)), drag: 2, life: rnd(.6, 1.1), r: sz * .3, grow: sz * .5, a: .45, col: '#8d8880', kind: 'smoke' })); });
      };
    }],
    bolt: [1.9, o => {
      const { x, y, sz, b } = o.at, k = king(o); let bolts = [], drawn = -1;
      const strike = () => { bolts = [zigzag(x + rnd(-2, 2) * sz, 0, x, y + sz * .35, sz * 1.1)]; for (let i = 0; i < 4; i++) { const p = bolts[0][Math.floor(rnd(.2, .8) * bolts[0].length)], s = pick([-1, 1]); bolts.push(zigzag(p[0], p[1], p[0] + s * rnd(1, 2.4) * sz, p[1] + rnd(1, 2.2) * sz, sz * .5)); } };
      const hits = [.3, .42, .62]; loud(() => { Snd.noise(.14, { filter: 'highpass', freq: 2200, v: .9, at: .3 }); say.boom(.34, .9); Snd.noise(1.2, { filter: 'lowpass', freq: 180, v: 1, curve: 1.4, at: .55 }); });
      move(o, k, [{ filter: 'none' }, { filter: 'none', offset: .15 }, { filter: 'brightness(0) invert(1)', offset: .16 }, { filter: 'brightness(0) invert(1)', offset: .38 }, { filter: 'brightness(.12)', offset: .42 }, { filter: 'brightness(.12)', offset: .85 }, { filter: 'none' }], 1900);
      return t => {
        shade(b, '#050a1c', .62 * ease(part(t, 0, .22)) * (1 - part(t, 1.1, 1.9)));
        const h = hits.filter(q => t >= q).length - 1; if (h < 0) return;
        if (h !== drawn) { drawn = h; strike(); if (!h) { rattle(o, sz * .12, 420); spray(o, 40, () => ({ ...out({ x, y: y + sz * .3 }, -rnd(.1, 3.04), sz * rnd(2, 8)), g: sz * 12, drag: 1, life: rnd(.4, .9), r: Math.max(1.4, sz * .03), col: pick(['#ffffff', '#bfe4ff', '#7ab8ff']), kind: 'streak' })); } }
        const a = 1 - part(t - hits[h], .04, h === 2 ? .4 : .16); shade(b, '#dcecff', a * .4); add(true);
        bolts.forEach((p, i) => { trace(p, sz * (i ? .1 : .2), '#4f8dff', a * .4); trace(p, sz * (i ? .03 : .07), '#ffffff', a); }); light('#9fcaff', x, y, sz * 2.6, a); add(false); scorch(o, .7 * (1 - part(t, 1.2, 1.9)));
        if (t > .7 && t < 1.4 && Math.random() < .35) spray(o, 1, () => ({ x: x + rnd(-.15, .15) * sz, y: y - sz * .2, vx: rnd(-.1, .1) * sz, vy: -sz * .8, life: .8, r: sz * .16, grow: sz * .25, a: .5, col: '#77716c', kind: 'smoke' }));
      };
    }],
    hole: [2.6, o => {
      const { x, y, sz, b } = o.at, k = king(o); loud(() => { Snd.tone(70, 1.9, { to: 34, type: 'sawtooth', v: .25, a: .5 }); Snd.noise(1.7, { freq: 260, q: .8, v: .5, curve: .6 }); say.boom(1.95, .5); });
      move(o, k, Array.from({ length: 13 }, (_, i) => { const q = i / 12, r = Math.sin(q * Math.PI) * sz * .55, a = q * q * 14; return { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(${q * q * 900}deg) scale(${Math.max(0, 1 - q * q)})` }; }), 1500, { delay: 300 });
      neighbors(o, (dx, dy, d) => { const p = Math.min(.8, 1.1 / d) * sz * .8; return { ms: 2150, keys: [{ transform: 'none' }, { transform: `translate(${-dx * p}px,${-dy * p}px) rotate(${dx * 18 + 8}deg) scale(${1 - .35 / d})`, offset: .8, easing: 'cubic-bezier(.3,1.7,.5,1)' }, { transform: 'none' }] }; });
      return t => {
        const q = ease(part(t, .05, .6)) * (1 - ease(part(t, 1.75, 1.98))), r = sz * .62 * q; shade(b, '#070212', .5 * ease(part(t, 0, .5)) * (1 - part(t, 1.9, 2.4)));
        if (t < 1.65) spray(o, 3, () => { const a = rnd(0, TAU), d = sz * rnd(1.6, 3.2), v = d * 1.7; return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: -Math.cos(a) * v + Math.sin(a) * v * .8, vy: -Math.sin(a) * v - Math.cos(a) * v * .8, drag: .6, life: .55, r: sz * rnd(.05, .13), col: pick(['#b98cff', '#7a5cff', '#ff9ad8', '#8fd0ff']) }; });
        if (r > 1) { add(true); light('#7a3cff', x, y, r * 3.4, .8); for (let i = 0; i < 3; i++) { c.save(); c.translate(x, y); c.rotate(t * (5 - i) + i * 2); c.scale(1, .82); c.globalAlpha = .85; c.strokeStyle = ['#ffd9a8', '#c79bff', '#7ab8ff'][i]; c.lineWidth = sz * .05; c.beginPath(); c.arc(0, 0, r * (1.18 + i * .2), 0, 4.2 - i * .6); c.stroke(); c.restore(); } add(false);
          c.globalAlpha = 1; c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
        once(o, 'pop', 1.96, () => { rattle(o, sz * .1, 380); spray(o, 34, () => ({ ...out(o.at, rnd(0, TAU), sz * rnd(2, 9)), drag: 3, life: rnd(.3, .6), r: sz * rnd(.08, .2), col: pick(['#ffffff', '#c79bff', '#8fd0ff']) })); });
        if (t > 1.95) { const s = t - 1.95; add(true); light('#e6d6ff', x, y, sz * 2.2, 1 - part(s, 0, .3)); add(false); ring(x, y, sz * 5 * (1 - Math.pow(1 - part(s, 0, .6), 3)), sz * .1, '#d9c2ff', 1 - part(s, 0, .6)); }
      };
    }],
    ufo: [3.1, o => {
      const { x, y, sz, b } = o.at, k = king(o), side = x < innerWidth / 2 ? 1 : -1, hover = Math.max(sz * .55, y - sz * 2.1), far = innerWidth / 2 + sz * 4;
      loud(() => { for (let i = 0; i < 9; i++) Snd.tone(i % 2 ? 620 : 500, .24, { to: i % 2 ? 500 : 620, v: .16, at: i * .23 }); Snd.tone(300, .8, { to: 1300, v: .22, at: 2.3 }); });
      const up = hover - y + sz * .1;
      move(o, k, [{ transform: 'none' }, { transform: `translate(0,${-sz * .12}px) rotate(-9deg)`, offset: .15 }, { transform: `translate(0,${up * .45}px) rotate(14deg) scale(.8)`, offset: .55 }, { transform: `translate(0,${up}px) rotate(-30deg) scale(.12)`, opacity: 1, offset: .98 }, { transform: `translate(0,${up}px) scale(0)`, opacity: 0 }], 1350, { delay: 800, easing: 'ease-in' });
      return t => {
        shade(b, '#04121a', .45 * ease(part(t, 0, .6)) * (1 - part(t, 2.3, 2.9)));
        const come = 1 - Math.pow(1 - part(t, 0, .7), 3), go = Math.pow(part(t, 2.3, 3), 3), ux = x - side * far * (1 - come) + side * far * go, uy = hover - go * sz * 3 + Math.sin(t * 5) * sz * .04, w = sz * .95, beam = ease(part(t, .65, .85)) * (1 - part(t, 2.15, 2.3));
        if (beam > 0) { const g = c.createLinearGradient(0, uy, 0, y + sz * .45); g.addColorStop(0, '#b8ffd0'); g.addColorStop(1, '#b8ffd000'); c.globalAlpha = .62 * beam * (.9 + Math.sin(t * 40) * .1); c.fillStyle = g; c.beginPath(); c.moveTo(ux - w * .28, uy); c.lineTo(ux + w * .28, uy); c.lineTo(ux + sz * .62, y + sz * .45); c.lineTo(ux - sz * .62, y + sz * .45); c.fill();
          if (Math.random() < .5) spray(o, 1, () => ({ x: x + rnd(-.45, .45) * sz, y: y + sz * .4, vx: 0, vy: up * 1.1, life: .7, r: sz * .07, col: '#c8ffdc' })); }
        c.save(); c.translate(ux, uy); c.rotate(side * (.18 * (1 - come) - .3 * go)); c.globalAlpha = 1;
        c.fillStyle = '#9fe9ff'; c.beginPath(); c.ellipse(0, -w * .12, w * .34, w * .34, 0, Math.PI, 0); c.fill(); c.fillStyle = '#3d7a4a'; c.beginPath(); c.ellipse(0, -w * .2, w * .1, w * .13, 0, 0, TAU); c.fill(); c.fillStyle = '#0b1310'; for (const e of [-1, 1]) { c.beginPath(); c.ellipse(e * w * .045, -w * .22, w * .025, w * .04, e * .4, 0, TAU); c.fill(); }
        const m = c.createLinearGradient(0, -w * .2, 0, w * .2); m.addColorStop(0, '#e8eef2'); m.addColorStop(.5, '#98a4ae'); m.addColorStop(1, '#4b545c'); c.fillStyle = m; c.beginPath(); c.ellipse(0, 0, w * .8, w * .2, 0, 0, TAU); c.fill();
        for (let i = -2; i <= 2; i++) { c.fillStyle = Math.floor(t * 9 + i + 9) % 3 ? '#5b6a4a' : '#d8ff5a'; c.beginPath(); c.arc(i * w * .28, w * .05 * (1.6 - Math.abs(i) * .4), w * .05, 0, TAU); c.fill(); } c.restore();
      };
    }],
    meteor: [2.5, o => {
      const { x, y, sz, b } = o.at, HIT = .7, sx = x + (x > innerWidth / 2 ? -1 : 1) * sz * 6, sy = Math.min(-sz, y - sz * 6), k = king(o), lines = crackLines(o.at, 9, sz * 2.4); let bang = null;
      move(o, k, [{ transform: 'none' }, { transform: `rotate(${sx > x ? 12 : -12}deg)` }], 400, { delay: 260 });   // it sees it coming
      loud(() => { Snd.noise(.7, { freq: 900, q: .7, v: .5, curve: .5 }); Snd.tone(900, .7, { to: 160, type: 'triangle', v: .2 }); say.boom(HIT, 1); });
      return t => {
        shade(b, '#1a0703', .45 * ease(part(t, 0, .5)) * (1 - part(t, 1.6, 2.4)));
        if (t < HIT) { const q = Math.pow(t / HIT, 1.5), mx = sx + (x - sx) * q, my = sy + (y - sy) * q, r = sz * (.25 + .3 * q);
          spray(o, 4, () => ({ x: mx + rnd(-.2, .2) * sz, y: my + rnd(-.2, .2) * sz, vx: (sx - x) * .25, vy: (sy - y) * .25, drag: 1, life: rnd(.25, .55), r: r * rnd(.6, 1.1), grow: -sz * .5, col: pick(FIRE) }));
          c.globalAlpha = 1; c.fillStyle = '#3b2a22'; c.beginPath(); c.arc(mx, my, r * .62, 0, TAU); c.fill(); add(true); light('#ffc24a', mx, my, r * 2.2, .9); add(false); return; }
        once(o, 'hit', HIT, () => { const p = o.at.pc(); k.remove(); if (p) shards(o, p, o.at, 6, 4); bang = blast(o, 1.05); });
        const fade = 1 - part(t, 1.7, 2.4); scorch(o, fade); drawCracks(o.at, lines, part(t, HIT, HIT + .16), fade, '#ffb060'); bang(t);
      };
    }],
    burn: [2.7, o => {
      const { x, y, sz } = o.at, k = king(o); loud(() => { Snd.noise(2, { freq: 520, q: .5, v: .55, curve: .7 }); for (let i = 0; i < 11; i++) Snd.noise(.03, { freq: rnd(1500, 3500), q: 1.5, v: .5, at: .2 + i * .16 + rnd(0, .1) }); });
      move(o, k, [{ filter: 'brightness(1)', clipPath: 'inset(-10% 0 0 0)' }, { filter: 'brightness(1.3) sepia(1) saturate(4)', offset: .2 }, { filter: 'brightness(.1)', clipPath: 'inset(-10% 0 0 0)', offset: .5 }, { filter: 'brightness(.05)', clipPath: 'inset(100% 0 0 0)' }], 2050);
      return t => {
        const top = y - sz * .45 + sz * .8 * part(t, 1.02, 2.05), heat = ease(part(t, 0, .35)) * (1 - part(t, 1.8, 2.2));
        if (heat > .05) { spray(o, 3.6 * heat, () => ({ x: x + rnd(-.3, .3) * sz, y: rnd(top, y + sz * .42), vx: rnd(-.25, .25) * sz, vy: -sz * rnd(.8, 2.4), life: rnd(.3, .65), r: sz * rnd(.14, .32), grow: -sz * .3, col: pick(FIRE) })); add(true); light('#ff7a2a', x, y, sz * 1.9, heat * (.45 + Math.sin(t * 31) * .06 + Math.sin(t * 17) * .06)); add(false); }
        if (t > .9 && t < 2.2) spray(o, .8, () => ({ x: x + rnd(-.3, .3) * sz, y: top, vx: rnd(-.2, .7) * sz, vy: -sz * rnd(.5, 1.6), drag: .4, life: rnd(.7, 1.2), r: sz * rnd(.03, .07), col: pick(['#2a2624', '#54504c', '#ff8a2a']), kind: 'chip' }));
        light('#0f0c0b', x, y + sz * .34, sz * .5, .75 * part(t, 1.3, 2) * (1 - part(t, 2.4, 2.7)));
      };
    }],
    ice: [2.5, o => {
      const { x, y, sz, b } = o.at, k = king(o), lines = crackLines(o.at, 7, sz * .5), flakes = Array.from({ length: 26 }, () => [rnd(0, TAU), rnd(.7, 3.2), rnd(.1, .22), rnd(0, 1)]);
      loud(() => { for (let i = 0; i < 9; i++) Snd.tone(rnd(1800, 3600), .3, { v: .06, at: i * .09 }); say.crack(1.2); say.crack(1.38); Snd.noise(.3, { filter: 'highpass', freq: 3000, v: .7, at: 1.4 }); });
      move(o, k, [{ filter: 'none' }, { filter: 'brightness(1.25) sepia(1) hue-rotate(165deg) saturate(3)' }], 700);
      return t => {
        const q = ease(part(t, 0, .8)), a = 1 - part(t, 1.8, 2.4), r = sz * 3.4 * q; c.save(); c.beginPath(); c.rect(b.left, b.top, b.width, b.height); c.clip(); light('#5cc3ff', x, y, r, .85 * a); light('#d8f4ff', x, y, r * .6, .7 * a);
        c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1, sz * .02);
        for (const [an, d, s, w] of flakes) { if (r < d * sz) continue; c.globalAlpha = .85 * a * part(r / sz, d, d + .4); const fx = x + Math.cos(an) * d * sz, fy = y + Math.sin(an) * d * sz; c.beginPath(); for (let j = 0; j < 3; j++) { const e = w + j * Math.PI / 3; c.moveTo(fx - Math.cos(e) * s * sz, fy - Math.sin(e) * s * sz); c.lineTo(fx + Math.cos(e) * s * sz, fy + Math.sin(e) * s * sz); } c.stroke(); } c.restore();
        if (t < 1.4) { c.globalAlpha = .38 * q; c.fillStyle = '#9fdcff'; c.fillRect(x - sz * .44, y - sz * .46, sz * .88, sz * .92); c.globalAlpha = .9 * q; c.strokeStyle = '#eafaff'; c.lineWidth = Math.max(1.5, sz * .03); c.strokeRect(x - sz * .44, y - sz * .46, sz * .88, sz * .92); if (t > 1.15) for (const l of lines) trace(l.slice(0, Math.max(2, Math.ceil(l.length * part(t, 1.15, 1.38)))), Math.max(1.2, sz * .025), '#ffffff', 1); }
        once(o, 'break', 1.4, () => { const p = o.at.pc(); k.remove(); if (p) { const n = o.els.length; shards(o, p, o.at, 3.6, 2.6); for (const e of o.els.slice(n)) e.style.filter = 'brightness(1.3) sepia(1) hue-rotate(165deg) saturate(2.5)'; } rattle(o, sz * .06, 260);
          spray(o, 46, () => ({ ...out(o.at, rnd(0, TAU), sz * rnd(1.5, 6)), g: sz * 9, drag: .8, life: rnd(.5, 1), r: sz * rnd(.05, .14), col: pick(['#ffffff', '#c8efff', '#8fd4ff']), kind: 'chip' })); });
      };
    }],
    fall: [2.4, o => {
      const { x, y, sz } = o.at, k = king(o), s = x > o.at.b.left + o.at.b.width / 2 ? -1 : 1; k.style.transformOrigin = s > 0 ? '78% 88%' : '22% 88%';
      loud(() => { Snd.tone(420, .5, { to: 160, type: 'triangle', v: .16, at: .35 }); for (const [at, v] of [[.86, 1], [1.12, .5], [1.27, .25]]) { Snd.noise(.06, { freq: 420, q: 1, v, at }); Snd.tone(105, .12, { to: 62, v: .7 * v, at }); } });
      move(o, k, [[0, 0], [-7, .1], [5, .2], [-4, .28], [90, .42], [74, .49], [90, .56], [84, .59], [90, .63], [90, 1]].map(([d, offset]) => ({ transform: `rotate(${d * s}deg)`, offset, easing: d === -4 ? 'cubic-bezier(.6,0,1,.6)' : 'ease-in-out' })), 2050);
      return () => once(o, 'thud', .86, () => { rattle(o, sz * .07, 260); neighbors(o, (dx, dy, d) => d > 3.2 ? null : { ms: 260, delay: d * 25, keys: [{ transform: 'none' }, { transform: `translate(0,${-sz * .16 / d}px)` }, { transform: 'none' }] });
        spray(o, 18, i => ({ x: x + s * sz * rnd(0, .8), y: y + sz * .4, vx: rnd(-1.6, 1.6) * sz, vy: -sz * rnd(.1, .7), drag: 2.4, life: rnd(.5, 1), r: sz * .16, grow: sz * .4, a: .55, col: '#a39a8c', kind: 'smoke' })); });
    }],
    works: [3, o => {
      const { b, sz } = o.at, COL = [['#ff5a6a', '#ffb0b8'], ['#ffd24a', '#fff1b0'], ['#5ad1ff', '#c8f0ff'], ['#7dff8a', '#d8ffdc'], ['#c98aff', '#ecd8ff']];
      const shots = Array.from({ length: 6 }, (_, i) => ({ at: i * .33, x: b.left + b.width * rnd(.12, .88), y: b.top + b.height * rnd(.12, .5), col: COL[i % 5], big: i === 5 ? 1.5 : 1 })); shots[5].x = o.at.x; shots[5].y = b.top + b.height * .4;
      loud(() => { for (const q of shots) { Snd.tone(500, .42, { to: 1500, v: .07, at: q.at }); say.boom(q.at + .45, .35); Snd.noise(.5, { filter: 'highpass', freq: 4000, v: .22, curve: 1.2, at: q.at + .6 }); } });
      return t => {
        shade(b, '#05060f', .55 * ease(part(t, 0, .4)) * (1 - part(t, 2.5, 3)));
        shots.forEach((q, i) => { const s = t - q.at; if (s < 0) return;
          if (s < .45) { const e = 1 - Math.pow(1 - s / .45, 2), py = b.bottom + (q.y - b.bottom) * e; add(true); light(q.col[1], q.x, py, sz * .16, 1); add(false); spray(o, 1, () => ({ x: q.x, y: py, vx: rnd(-.2, .2) * sz, vy: sz, life: .3, r: sz * .07, col: q.col[0] })); }
          else once(o, 'b' + i, q.at + .45, () => spray(o, 54 * q.big, f => ({ ...out(q, f * TAU, sz * rnd(2.2, 5.2) * q.big), drag: 2, g: sz * 2.4, life: rnd(.7, 1.25), r: Math.max(1.6, sz * .045), col: pick(q.col), kind: 'streak' })));
          if (s >= .45 && s < .7) { add(true); light(q.col[1], q.x, q.y, sz * 1.8 * q.big, 1 - part(s, .45, .7)); add(false); } });
      };
    }],
    shake: [.6, o => { rattle(o, 6, 450); }],
    zoom: [2, o => {
      const { root, b, x, y, sz } = o.at; root.style.transformOrigin = (x - b.left) / b.width * 100 + '% ' + (y - b.top) / b.height * 100 + '%';
      const a = move(o, root, [{ transform: 'scale(1)' }, { transform: 'scale(1.1)', offset: .3 }, { transform: 'scale(1.1)', offset: .75 }, { transform: 'scale(1)' }], 2000, { easing: 'ease-in-out', fill: 'none' });
      a.onfinish = a.oncancel = () => { root.style.transformOrigin = ''; };
      return t => ring(x, y, sz * 2.4 * ease(part(t, 0, .8)), sz * .06, look('fxKing'), .9 * (1 - part(t, .1, .8)));
    }],
    shatter: [1.8, o => {
      const { root, x, y, sz } = o.at, lines = crackLines(o.at, 11, o.at.b.width * .95), col = look('fxKing'); loud(() => say.crack());
      for (const s of root.querySelectorAll('.sq')) { const r = s.getBoundingClientRect(), dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y, l = Math.hypot(dx, dy), d = l / sz, f = l ? 14 / (1 + d * .35) / l : 0;
        move(o, s, [{ transform: 'none' }, { transform: `translate(${dx * f}px,${dy * f}px) rotate(${rnd(-4, 4)}deg)`, offset: .3 }, { transform: 'none' }], 1000, { delay: d * 45, easing: 'ease-out', fill: 'none' }); }
      sparks(o, o.at, col, 14); return t => { const a = 1 - part(t, 1, 1.7); drawCracks(o.at, lines, part(t, 0, .42), a * .5, col); drawCracks(o.at, lines, part(t, 0, .42), a, '#ffffff'); };
    }]
  };

  // ----- the smaller ones -----
  function sparks(o, at, col, n) { const { sz } = at; spray(o, n * 2, () => ({ ...out(at, rnd(0, TAU), sz * rnd(1.5, 4.5)), drag: 3.5, life: rnd(.35, .7), r: sz * rnd(.08, .2), col })); spray(o, n, () => ({ ...out(at, rnd(0, TAU), sz * rnd(3, 6)), drag: 3, life: rnd(.25, .5), r: Math.max(1.5, sz * .03), col: '#ffffff', kind: 'streak' })); }
  const CAPTURE = {
    sparks: [.75, (o, p, col) => { const { x, y, sz } = o.at; sparks(o, o.at, col, 11); return t => ring(x, y, sz * 1.1 * ease(part(t, 0, .45)), sz * .06, col, .9 * (1 - part(t, .05, .5))); }],
    broken: [1.2, (o, p, col) => { if (p) shards(o, p, o.at, 2.2, 2.4); const { sz } = o.at; spray(o, 12, () => ({ ...out(o.at, rnd(0, TAU), sz * rnd(1, 3)), g: sz * 9, life: rnd(.4, .8), r: sz * rnd(.04, .09), col, kind: 'chip' })); }],
    smoke: [1.1, o => { const { sz } = o.at; spray(o, 18, () => ({ ...out(o.at, rnd(0, TAU), sz * rnd(.3, 1.9)), drag: 3, g: -sz * .5, life: rnd(.5, 1), r: sz * rnd(.2, .34), grow: sz * .45, a: .7, col: pick(['#e6e3dd', '#c9c5be', '#a8a49d']), kind: 'smoke' })); }],
    coins: [1.2, o => { const { sz } = o.at; loud(() => { Snd.tone(1320, .07, { type: 'triangle', v: .14, at: .06 }); Snd.tone(1760, .16, { type: 'triangle', v: .14, at: .13 }); }); spray(o, 13, () => ({ ...out(o.at, -rnd(.6, 2.54), sz * rnd(3, 5.5)), g: sz * 13, life: rnd(.7, 1.05), r: sz * .1, col: pick(['#ffd24a', '#f0b429', '#ffe89a']), kind: 'dot' })); }]
  };
  const SMALL = {
    promo: [1.5, (o, p, col) => {
      const { x, y, sz } = o.at, stars = Array.from({ length: 9 }, (_, i) => [rnd(-.6, .6), rnd(.05, .7), rnd(.1, .2)]);
      return t => {
        const a = ease(part(t, 0, .18)) * (1 - part(t, .7, 1.4)), top = Math.max(0, y - sz * 3.4), g = c.createLinearGradient(0, top, 0, y + sz * .45); g.addColorStop(0, col + '00'); g.addColorStop(1, col); add(true); c.globalAlpha = .6 * a; c.fillStyle = g; const w = sz * .46 * (1 - .35 * part(t, .6, 1.4)); c.fillRect(x - w, top, w * 2, y + sz * .45 - top); light(col, x, y, sz * 1.3, a * .8);
        for (const [dx, at, s] of stars) { const q = part(t, at, at + .7); if (q <= 0 || q >= 1) continue; const px = x + dx * sz, py = y + sz * (.35 - 1.7 * q), r = s * sz * Math.sin(q * Math.PI); c.globalAlpha = 1; c.fillStyle = '#ffffff'; c.beginPath(); for (let j = 0; j < 8; j++) { const e = j * Math.PI / 4, k = j % 2 ? r * .25 : r; c.lineTo(px + Math.cos(e) * k, py + Math.sin(e) * k); } c.fill(); light(col, px, py, r * 2, .7); }
        add(false); ring(x, y, sz * 1.5 * ease(part(t, 0, .5)), sz * .05, col, .9 * (1 - part(t, .1, .55)));
      };
    }],
    blunder: [1.5, o => {
      const { x, y, sz } = o.at, lines = crackLines(o.at, 7, sz * .95), p = o.at.pc();
      if (p) move(o, p, [0, -7, 7, -5, 5, -2, 0].map(d => ({ transform: `rotate(${d}deg)` })), 500, { fill: 'none' });
      return t => { const a = 1 - part(t, .9, 1.45), q = part(t, 0, .2), s = sz * (1.9 - .9 * ease(q)); c.globalAlpha = .4 * a * (1 - part(t, 0, .5)); c.fillStyle = '#e02a2a'; c.fillRect(x - sz / 2, y - sz / 2, sz, sz); drawCracks(o.at, lines, part(t, .12, .3), a * .9, '#ffffff');
        c.globalAlpha = a * q; c.font = `900 ${s * .8}px system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = sz * .1; c.lineJoin = 'round'; c.strokeStyle = '#ffffff'; c.fillStyle = '#d13a37'; const ty = Math.max(sz * .5, y - sz * .75 - sz * .25 * part(t, .3, 1.5)); c.strokeText('??', x, ty); c.fillText('??', x, ty); };
    }]
  };

  // ----- playing them -----
  let before = '';
  function choose() {   // 'random': a different one than last time
    let k; do k = pick(MATES)[0]; while (k === before || k === 'shake'); return before = k;
  }
  function mate(root, i, kind = S.fxMate) {
    if (kind === 'off' || reduced()) return; if (kind === 'random') kind = choose(); if (!MATE[kind]) return;
    const at = place(root, i); if (!at || !seen(at)) return; for (const o of [...runs]) if (o.mate) stop(o);
    run(at, MATE[kind][0], MATE[kind][1], true);
  }
  function capture(root, i, piece, col, kind = S.fxCapKind) {
    const at = place(root, i); if (!at || reduced() || !seen(at)) return; const f = CAPTURE[kind] || CAPTURE.sparks;
    let p = null; if (piece && kind === 'broken' && !(root === boardEl && /^[wb]|all/.test(boardEl.dataset.blind || ''))) p = pieceEl(piece);
    run(at, f[0], o => f[1](o, p, col));
  }
  function small(name, root, i, col) { const at = place(root, i); if (at && !reduced() && seen(at)) run(at, SMALL[name][0], o => SMALL[name][1](o, null, col)); }
  function check(root, i) {
    const at = place(root, i); if (!at || reduced()) return; const el = at.pc(), col = look('fxKing'), { x, y, sz } = at;
    if (el) { el.classList.add('kshake'); setTimeout(() => el.classList.remove('kshake'), 650); }
    if (seen(at)) run(at, .7, () => t => ring(x, y, sz * 1.7 * ease(part(t, 0, .6)), sz * .07, col, .9 * (1 - part(t, .05, .65))));
  }
  const left = () => Math.max(0, ...runs.filter(o => o.mate).map(o => (o.dur - (performance.now() - o.t0) / 1000) * 1000));
  // nobody has to sit through it: a click or a key ends the checkmate effect, and does what it always does
  const skip = () => { for (const o of [...runs]) if (o.mate && performance.now() - o.t0 > 250) stop(o); };
  addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true);
  addEventListener('resize', () => { for (const o of [...runs]) stop(o); });
  addEventListener('scroll', () => { for (const o of [...runs]) if (Math.abs(o.at.root.getBoundingClientRect().top - o.at.b.top) > 24) stop(o); }, true);
  return { MATES, mate, capture, small, check, left, reduced, stop: () => { for (const o of [...runs]) stop(o); }, active: () => runs.length };
})();

// after a move on the board. san is the move as it is written; without it, the last one of the game
function fxAfterMove(m, san) {
  if (blFx.reduced() || !m) return;
  if (san === undefined) san = (log[log.length - 1] && log[log.length - 1].san) || '';
  const node = mode === 'ana' && AN ? AN.node : null, mate = /#/.test(san), chk = /\+/.test(san), kind = node && AN.review && !(AN.retry && AN.retry.active) ? node.kind : '';
  const king = (mate || chk) ? cur.b.findIndex(p => p && p.toUpperCase() === 'K' && colorOf(p) === cur.turn) : -1;
  const capSq = (m.cap || m.ep) ? (m.ep ? ((m.from & ~7) | (m.to & 7)) : m.to) : -1;
  setTimeout(() => {
    if (node && (mode !== 'ana' || !AN || AN.node !== node)) return;   // already looking at another move
    try {
      if (S.fxBurst && capSq >= 0) blFx.capture(boardEl, capSq, m.cap, look('fxBurstCol'));
      if (S.fxPromo && m.promo) blFx.small('promo', boardEl, m.to, look('fxDropCol'));
      if (S.fxBlunder && kind === 'blunder') blFx.small('blunder', boardEl, m.to);
      if (S.fxCheckFx && king >= 0) blFx.check(boardEl, king);
      if (mate && king >= 0) blFx.mate(boardEl, king);
    } catch (e) {}
  }, S.anim === 'off' ? 0 : 160);
}
