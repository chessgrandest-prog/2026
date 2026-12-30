/* FPS Chess sounds. Everything is made in the browser, there are no sound files.
   A shot is a few layers on top of each other: a sharp crack, a body, a thump you feel more than hear, and a tail that dies away in the room. */
//        crack: [filter, seconds, volume]  body: the same  thump: [from Hz, to Hz, seconds, volume]  tail: [filter, seconds, volume]
const SHOT = {
  p:{crack:[3200, .035, .3], body:[1500, .11, .34], thump:[190, 60, .1, .3], tail:[900, .28, .07]},
  n:{crack:[4200, .022, .2], body:[2100, .07, .24], thump:[170, 75, .06, .18], tail:[1200, .14, .035]},
  b:{crack:[2400, .06, .42], body:[800, .3, .5], thump:[130, 32, .34, .55], tail:[480, 1.1, .2]},
  r:{crack:[2600, .02, .16], body:[1200, .06, .26], thump:[120, 55, .06, .24], tail:[700, .1, .03]},
  q:{crack:[3600, .028, .24], body:[1700, .09, .3], thump:[160, 58, .08, .25], tail:[1000, .2, .05]},
  k:{crack:[1900, .06, .38], body:[950, .22, .52], thump:[110, 34, .26, .5], tail:[520, .6, .14]},
  // the other guns, see snd in arms.js
  rev:{crack:[2800, .05, .36], body:[1100, .18, .44], thump:[150, 44, .18, .42], tail:[700, .5, .11]},
  blun:{crack:[1700, .05, .34], body:[850, .2, .5], thump:[120, 38, .22, .46], tail:[480, .45, .12]},
  xbow:{crack:[1500, .03, .16], body:[620, .07, .3], thump:[240, 90, .08, .3], tail:[2600, .16, .03]},
  mark:{crack:[2800, .045, .34], body:[1000, .17, .4], thump:[150, 42, .18, .4], tail:[620, .6, .12]},
  rail:{crack:[5200, .09, .3], body:[2400, .2, .22], thump:[520, 40, .3, .4], tail:[3000, .6, .07]},
  beam:{crack:[6000, .015, .06], body:[3400, .04, .06], thump:[1250, 620, .06, .07], tail:[2000, .05, .01]},
  claw:{crack:[1900, .05, .1], body:[900, .12, .2], thump:[210, 70, .09, .2], tail:[1400, .12, .03]},   // a swipe, not a shot
  mag:{crack:[2100, .06, .42], body:[820, .26, .52], thump:[120, 30, .3, .58], tail:[460, .9, .17]}
};
export function makeSound(cfg){   // cfg(): the settings
  let ac = null, master = null, hiss = null, farAt = 0;
  function ctx(){
    if (cfg().muted) return null;
    if (!ac){
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e){ return null; }
      const squash = ac.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 5; squash.attack.value = .002; squash.release.value = .12;   // eight guns at once stay below the point where speakers crackle
      master = ac.createGain(); master.gain.value = cfg().vol * cfg().vg / 1e4; master.connect(squash); squash.connect(ac.destination);
      const n = ac.sampleRate * 2; hiss = ac.createBuffer(1, n, ac.sampleRate); const a = hiss.getChannelData(0); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;   // one piece of noise for everything
    }
    if (ac.state === 'suspended') ac.resume(); return ac;
  }
  const out = (c, pan) => { if (!pan || !c.createStereoPanner) return master; const p = c.createStereoPanner(); p.pan.value = pan; p.connect(master); return p; };
  function tone(f, d, type, vol, to, wait = 0, pan = 0){
    const c = ctx(); if (!c || vol < .002) return; const t = c.currentTime + wait, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(out(c, pan)); o.start(t); o.stop(t + d);
  }
  function puff(d, vol, fc, type = 'lowpass', wait = 0, pan = 0, q = .7){
    const c = ctx(); if (!c || vol < .002) return; const t = c.currentTime + wait, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = hiss; fl.type = type; fl.frequency.value = fc; fl.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    s.connect(fl); fl.connect(g); g.connect(out(c, pan)); s.start(t, Math.random() * 1.5, d + .02);
  }
  const click = (f, v, wait = 0, pan = 0) => { puff(.03, v, f, 'bandpass', wait, pan, 3); tone(f / 6, .025, 'square', v * .3, f / 9, wait, pan); };
  const theirs = (e, half) => (cfg().vs ?? 100) / 100 * (.45 + .55 * e.dull) / (1 + e.d / half);   // how loud something somebody else does is. half: metres until it is half as loud. vs: the slider for it
  return {
    raw:{tone, puff, click},   // for the finishers and the sprays, which make their own
    volume(v){ if (master) master.gain.value = v; },
    shot(t, near, ear){   // ear: how far away it was and on which side
      const s = SHOT[t], now = performance.now(); if (!s) return;
      if (!near){ if (now - farAt < 40) return; farAt = now; }
      const d = near ? 0 : ear ? ear.d : 6, pan = ear ? ear.pan : 0, v = near ? 1 : .62 / (1 + d / 9), dull = 1 / (1 + d / 14), w = .94 + Math.random() * .12;
      puff(s.crack[1], s.crack[2] * v * dull, s.crack[0] * w, 'highpass', 0, pan); puff(s.body[1], s.body[2] * v, s.body[0] * w * dull, 'lowpass', 0, pan);
      tone(s.thump[0] * w, s.thump[2], 'sine', s.thump[3] * v, s.thump[1], 0, pan); if (near || d < 14) puff(s.tail[1], s.tail[2] * (near ? 1 : .7), s.tail[0], 'lowpass', .015, pan);
    },
    reload(t, part, e, k = 1){   // part 0: the magazine comes out, 1: a new one goes in, 2: ready. e: somebody else's, and where they are
      const v = e ? theirs(e, 7) * k * 1.5 : 1, pan = e ? e.pan : 0, low = (t === 'r' || t === 'k' ? .7 : 1) * (e ? .6 + .4 * e.dull : 1); if (part === 0){ click(2600 * low, .16 * v, 0, pan); puff(.09, .05 * v, 1800, 'bandpass', .03, pan); } else if (part === 1){ click(1700 * low, .22 * v, 0, pan); tone(130 * low, .06, 'triangle', .14 * v, 80, 0, pan); } else { click(3000 * low, .16 * v, 0, pan); click(2100 * low, .2 * v, .085, pan); }
    },
    shell(){ if (Math.random() < .5) tone(2600 + Math.random() * 1400, .05, 'triangle', .014, 2300); },
    bolt(kind){ if (kind === 'pump'){ click(1300, .2); click(1000, .24, .15); } else { click(2400, .13); click(1800, .17, .2); } },
    empty(){ click(3400, .1); },
    whirr(k){ tone(90 + 170 * k, .07, 'sawtooth', .028, 100 + 180 * k); },
    step(v = 1, e){   // e: somebody else's, and where they are: a knock of wood on the floor, lower for the heavy ones
      if (!e) return void puff(.05, .05 * v, 420 + Math.random() * 200); const k = theirs(e, 6) * v, f = (e.behind ? .75 : 1) * e.dull; puff(.055, .34 * k, (900 + Math.random() * 260) * f, 'lowpass', 0, e.pan); puff(.02, .12 * k * e.dull, 2300 * f, 'bandpass', 0, e.pan, 2); tone((v > 1.2 ? 105 : 150) * (.95 + Math.random() * .1), .07, 'triangle', .2 * k, 62, 0, e.pan);
    },
    land(e, v = 1){ const k = e ? theirs(e, 7) * v * 1.4 : 1, p = e ? e.pan : 0; puff(.11, .16 * k, 320, 'lowpass', 0, p); tone(95, .1, 'sine', .14 * k, 45, 0, p); },
    slide(e){ const k = e ? theirs(e, 8) * 1.3 : 1, p = e ? e.pan : 0; puff(.5, .12 * k, 1500, 'bandpass', 0, p, .8); puff(.36, .1 * k, 480, 'lowpass', .04, p); },
    shove(e){ const k = e ? theirs(e, 8) * 1.4 : 1, p = e ? e.pan : 0; puff(.16, .17 * k, 700, 'bandpass', 0, p, 1.1); }, thud(e){ const k = e ? theirs(e, 10) * 1.4 : 1, p = e ? e.pan : 0; puff(.06, .42 * k, 900, 'lowpass', 0, p); tone(185, .11, 'triangle', .3 * k, 60, 0, p); tone(520, .05, 'square', .05 * k, 240, 0, p); },
    tip(e){ const k = e ? theirs(e, 9) * 1.4 : 1, p = e ? e.pan : 0; puff(.07, .3 * k, 1000, 'lowpass', .45, p); tone(210, .1, 'triangle', .22 * k, 90, .45, p); for (let i = 0; i < 4; i++) tone(330 - i * 20, .05, 'triangle', .09 * k / (i + 1), 200, .62 + i * .09, p); }, spin(e){ const k = e ? theirs(e, 9) * 1.4 : 1, p = e ? e.pan : 0; for (let i = 0; i < 6; i++) puff(.13, .07 * k, 700 + i * 130, 'bandpass', i * .15, p, 2); }, offer(e){ const k = e ? theirs(e, 9) * 1.4 : 1, p = e ? e.pan : 0; tone(392, .16, 'triangle', .1 * k, 392, 0, p); tone(330, .28, 'triangle', .1 * k, 326, .18, p); },
    shatter(ear){   // porcelain, meet floor
      const p = ear ? ear.pan : 0, v = ear ? 1 / (1 + ear.d / 12) : 1; puff(.05, .34 * v, 2600, 'highpass', 0, p); puff(.32, .2 * v, 3800, 'bandpass', .01, p, 1.2); tone(150, .14, 'sine', .26 * v, 50, 0, p);
      for (let i = 0; i < 9; i++) tone(1500 + Math.random() * 3400, .05 + Math.random() * .1, i % 2 ? 'triangle' : 'sine', (.05 - i * .004) * v, 1100 + Math.random() * 900, .03 + i * .05 + Math.random() * .05, p);
    },
    hit:head => { tone(head ? 1500 : 900, .06, 'square', .06, head ? 1100 : 500); if (head) tone(2300, .09, 'triangle', .05, 1900, .02); }, down:() => { tone(700, .1, 'square', .07, 1400); tone(1400, .16, 'triangle', .09, 1900, .07); }, hurt:() => { tone(160, .18, 'sawtooth', .12, 70); puff(.08, .16, 700); },
    ping:() => { tone(1180, .09, 'sine', .13, 1180); tone(1570, .16, 'sine', .11, 1570, .08); }, chat:() => tone(820, .07, 'sine', .08, 980),
    // things on the map, the hand, and the announcer's little fanfare. p: how far away and on which side, see ear() in game.js
    boing:p => { const v = p ? 1 / (1 + p.d / 7) : 1, q = p ? p.pan : 0; tone(170, .3, 'triangle', .22 * v, 620, 0, q); tone(340, .22, 'sine', .1 * v, 1050, .03, q); },
    zip:() => { puff(.12, .05, 3200, 'bandpass', 0, 0, 4); tone(900 + Math.random() * 80, .1, 'sawtooth', .012, 960); }, swap:() => { puff(.07, .07, 1500, 'bandpass'); click(2200, .14, .12); click(1500, .16, .3); }, scope:() => { click(3000, .07); click(2300, .05, .06); }, clank:() => { click(1100, .16); click(800, .18, .09); },
    boom:p => { const v = p ? 1 / (1 + p.d / 16) : 1, q = p ? p.pan : 0; puff(.07, .5 * v, 1500, 'highpass', 0, q); puff(.5, .6 * v, 620, 'lowpass', 0, q); tone(95, .5, 'sine', .6 * v, 26, 0, q); puff(1.2, .16 * v, 300, 'lowpass', .05, q); },
    // things that are thrown
    toss:p => { const v = p ? 1 / (1 + p.d / 8) : 1; puff(.2, .16 * v, 900, 'bandpass', 0, p ? p.pan : 0, 1.5); }, thunk:p => { const v = 1 / (1 + p.d / 10); puff(.06, .3 * v, 700, 'lowpass', 0, p.pan); tone(170, .09, 'triangle', .2 * v, 70, 0, p.pan); },
    clang:(p, k) => { const v = 1 / (1 + p.d / 10); tone(1900 * k, .22, 'triangle', .07 * v, 1750 * k, 0, p.pan); tone(2870 * k, .14, 'sine', .05 * v, 2700 * k, 0, p.pan); puff(.03, .12 * v, 3000 * k, 'bandpass', 0, p.pan); },
    tick:p => tone(1500, .05, 'square', .035 / (1 + p.d / 8), 1500, 0, p.pan), rumble:p => puff(.22, .3 / (1 + p.d / 7), 190, 'lowpass', 0, p.pan),
    falling:p => { const v = 1 / (1 + p.d / 14); tone(1300, 1.35, 'sine', .11 * v, 210, 0, p.pan); }, slam:p => { const v = 1 / (1 + p.d / 22); puff(.09, .5 * v, 900, 'lowpass', 0, p.pan); tone(70, .9, 'sine', .75 * v, 22, 0, p.pan); puff(.8, .5 * v, 260, 'lowpass', .02, p.pan); for (let i = 0; i < 6; i++) tone(700 + Math.random() * 1600, .08, 'triangle', .05 * v, 500, .12 + i * .06, p.pan); },
    scream:p => { const v = p ? 1 / (1 + p.d / 16) : 1, q = p ? p.pan : 0; tone(620, 1.15, 'sawtooth', .11 * v, 1240, 0, q); tone(655, 1.1, 'sawtooth', .08 * v, 1330, .02, q); tone(1900, .8, 'square', .025 * v, 2500, .12, q); puff(1.1, .2 * v, 2600, 'bandpass', .02, q, 1.4); tone(240, 1.3, 'sawtooth', .07 * v, 130, .05, q); },
    stomp:p => { const v = p ? 1 / (1 + p.d / 14) : 1, q = p ? p.pan : 0; tone(70, .5, 'sine', .5 * v, 28, 0, q); puff(.4, .4 * v, 260, 'lowpass', 0, q); puff(.5, .12 * v, 1400, 'bandpass', .05, q, .8); },
    cough:p => { const v = p ? 1.5 / (1 + p.d / 8) : .8, q = p ? p.pan : 0, k = .85 + Math.random() * .35; for (const [a, l] of [[0, 1], [.24, .75]]){ puff(.13, .32 * v * l, 950 * k, 'bandpass', a, q, 1.6); puff(.05, .2 * v * l, 2600, 'bandpass', a, q, 1.2); tone(190 * k, .12, 'sawtooth', .09 * v * l, 110 * k, a, q); } },   // somebody who should have been quiet
    groan:p => { const v = p ? 1 / (1 + p.d / 9) : 1, q = p ? p.pan : 0, f = 78 + Math.random() * 26; tone(f, .9, 'sawtooth', .09 * v, f * .62, 0, q); tone(f * 1.51, .7, 'triangle', .06 * v, f * .9, .06, q); puff(.7, .05 * v, 500, 'bandpass', .05, q, 2); },
    fanfare:n => { for (let i = 0; i < Math.min(4, n); i++) tone(392 * Math.pow(2, i * 4 / 12), .16, 'triangle', .13, 0, i * .085); }, sad:() => { tone(311, .2, 'triangle', .11, 305); tone(233, .45, 'triangle', .11, 196, .2); }, lookup:() => { for (let i = 0; i < 2; i++) tone(990, .09, 'square', .05, 990, i * .13); },
    ab:() => tone(300, .25, 'triangle', .1, 900), move:() => tone(220, .08, 'triangle', .1, 160),
    cap:() => { puff(.12, .3, 1500); tone(140, .15, 'square', .08, 80); },
    win:() => { tone(523, .15, 'triangle', .12); tone(784, .3, 'triangle', .12, 0, .14); }, lose:() => tone(300, .5, 'sawtooth', .1, 80),
    wave:() => { tone(196, .35, 'sawtooth', .07, 190); tone(294, .5, 'sawtooth', .07, 290, .22); tone(98, .6, 'sine', .2, 90); }, perk:() => { tone(660, .1, 'triangle', .1); tone(990, .2, 'triangle', .1, 0, .09); }, alarm:() => { for (let i = 0; i < 3; i++) tone(880, .1, 'square', .045, 660, i * .17); }
  };
}
