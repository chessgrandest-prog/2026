/* FPS Chess sounds. Everything is made in the browser, there are no sound files.
   A shot is a few layers on top of each other: a sharp crack, a body, a thump you feel more than hear, and a tail that dies away in the room. */
//        crack: [filter, seconds, volume]  body: the same  thump: [from Hz, to Hz, seconds, volume]  tail: [filter, seconds, volume]
const SHOT = {
  p:{crack:[3200, .035, .3], body:[1500, .11, .34], thump:[190, 60, .1, .3], tail:[900, .28, .07]},
  n:{crack:[4200, .022, .2], body:[2100, .07, .24], thump:[170, 75, .06, .18], tail:[1200, .14, .035]},
  b:{crack:[2400, .06, .42], body:[800, .3, .5], thump:[130, 32, .34, .55], tail:[480, 1.1, .2]},
  r:{crack:[2600, .02, .16], body:[1200, .06, .26], thump:[120, 55, .06, .24], tail:[700, .1, .03]},
  q:{crack:[3600, .028, .24], body:[1700, .09, .3], thump:[160, 58, .08, .25], tail:[1000, .2, .05]},
  k:{crack:[1900, .06, .38], body:[950, .22, .52], thump:[110, 34, .26, .5], tail:[520, .6, .14]}
};
export function makeSound(cfg){   // cfg(): the settings
  let ac = null, master = null, hiss = null, farAt = 0;
  function ctx(){
    if (cfg().muted) return null;
    if (!ac){
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e){ return null; }
      const squash = ac.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 5; squash.attack.value = .002; squash.release.value = .12;   // eight guns at once stay below the point where speakers crackle
      master = ac.createGain(); master.gain.value = cfg().vol / 100; master.connect(squash); squash.connect(ac.destination);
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
  const click = (f, v, wait = 0) => { puff(.03, v, f, 'bandpass', wait, 0, 3); tone(f / 6, .025, 'square', v * .3, f / 9, wait); };
  return {
    volume(v){ if (master) master.gain.value = v; },
    shot(t, near, ear){   // ear: how far away it was and on which side
      const s = SHOT[t], now = performance.now(); if (!s) return;
      if (!near){ if (now - farAt < 40) return; farAt = now; }
      const d = near ? 0 : ear ? ear.d : 6, pan = ear ? ear.pan : 0, v = near ? 1 : .62 / (1 + d / 9), dull = 1 / (1 + d / 14), w = .94 + Math.random() * .12;
      puff(s.crack[1], s.crack[2] * v * dull, s.crack[0] * w, 'highpass', 0, pan); puff(s.body[1], s.body[2] * v, s.body[0] * w * dull, 'lowpass', 0, pan);
      tone(s.thump[0] * w, s.thump[2], 'sine', s.thump[3] * v, s.thump[1], 0, pan); if (near || d < 14) puff(s.tail[1], s.tail[2] * (near ? 1 : .7), s.tail[0], 'lowpass', .015, pan);
    },
    reload(t, part){   // part 0: the magazine comes out, 1: a new one goes in, 2: ready
      const low = t === 'r' || t === 'k' ? .7 : 1; if (part === 0){ click(2600 * low, .16); puff(.09, .05, 1800, 'bandpass', .03); } else if (part === 1){ click(1700 * low, .22); tone(130 * low, .06, 'triangle', .14, 80); } else { click(3000 * low, .16); click(2100 * low, .2, .085); }
    },
    shell(){ if (Math.random() < .5) tone(2600 + Math.random() * 1400, .05, 'triangle', .014, 2300); },
    bolt(kind){ if (kind === 'pump'){ click(1300, .2); click(1000, .24, .15); } else { click(2400, .13); click(1800, .17, .2); } },
    empty(){ click(3400, .1); },
    whirr(k){ tone(90 + 170 * k, .07, 'sawtooth', .028, 100 + 180 * k); },
    step(v = 1){ puff(.05, .05 * v, 420 + Math.random() * 200); }, land(){ puff(.11, .16, 320); tone(95, .1, 'sine', .14, 45); },
    shatter(ear){   // porcelain, meet floor
      const p = ear ? ear.pan : 0, v = ear ? 1 / (1 + ear.d / 12) : 1; puff(.05, .34 * v, 2600, 'highpass', 0, p); puff(.32, .2 * v, 3800, 'bandpass', .01, p, 1.2); tone(150, .14, 'sine', .26 * v, 50, 0, p);
      for (let i = 0; i < 9; i++) tone(1500 + Math.random() * 3400, .05 + Math.random() * .1, i % 2 ? 'triangle' : 'sine', (.05 - i * .004) * v, 1100 + Math.random() * 900, .03 + i * .05 + Math.random() * .05, p);
    },
    hit:head => { tone(head ? 1500 : 900, .06, 'square', .06, head ? 1100 : 500); if (head) tone(2300, .09, 'triangle', .05, 1900, .02); }, down:() => { tone(700, .1, 'square', .07, 1400); tone(1400, .16, 'triangle', .09, 1900, .07); }, hurt:() => { tone(160, .18, 'sawtooth', .12, 70); puff(.08, .16, 700); },
    ping:() => { tone(1180, .09, 'sine', .13, 1180); tone(1570, .16, 'sine', .11, 1570, .08); }, chat:() => tone(820, .07, 'sine', .08, 980),
    ab:() => tone(300, .25, 'triangle', .1, 900), move:() => tone(220, .08, 'triangle', .1, 160),
    cap:() => { puff(.12, .3, 1500); tone(140, .15, 'square', .08, 80); },
    win:() => { tone(523, .15, 'triangle', .12); tone(784, .3, 'triangle', .12, 0, .14); }, lose:() => tone(300, .5, 'sawtooth', .1, 80),
    wave:() => { tone(196, .35, 'sawtooth', .07, 190); tone(294, .5, 'sawtooth', .07, 290, .22); tone(98, .6, 'sine', .2, 90); }, perk:() => { tone(660, .1, 'triangle', .1); tone(990, .2, 'triangle', .1, 0, .09); }, alarm:() => { for (let i = 0; i < 3; i++) tone(880, .1, 'square', .045, 660, i * .17); }
  };
}
