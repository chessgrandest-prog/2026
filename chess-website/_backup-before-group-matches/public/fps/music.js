/* Blunderground, the music of the main screen. All of it is made here, there is no recording: a low hum that moves between three notes, a heartbeat,
   a chess clock ticking, a bell now and then, and every so often a train somewhere below.
   compose(ac, out) writes it into any audio context, makeMusic() decides when it plays: only while on() says so, after the first click, never in a hidden tab. */
const BEAT = 1.2, BAR = 8 * BEAT, D = 73.42, ROOTS = [0, 0, 1, 0, 0, -4, 1, 0], BELLS = [12, 13, 19, 20, 24, 25, 31], hz = n => D * Math.pow(2, n / 12);   // half steps above a low D

export function compose(ac, out, rnd = Math.random){
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; }, low = (f, to, q = .5) => { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; l.Q.value = q; l.connect(to); return l; };
  const osc = (type, f, to, tune = 0) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = tune; o.connect(to); return o; }, t0 = ac.currentTime + .05;
  // the hum: two saws a hair apart and a fifth, behind a filter that opens and closes by itself
  const air = low(260, gain(.12, out), 1.5), hum = [[osc('sawtooth', D, air, -5), 0], [osc('sawtooth', D, air, 6), 0], [osc('triangle', D * 2, gain(.6, air)), 12], [osc('sine', D * 1.5, gain(.5, air)), 7]]; for (const [o] of hum) o.start(t0);
  osc('sine', .043, gain(110, air.frequency)).start(t0);
  // the echo behind the bells
  const echo = ac.createDelay(2), again = gain(.52, echo), wet = low(1500, gain(.55, out)); echo.delayTime.value = BEAT * .75; echo.connect(again); echo.connect(wet);
  const n = ac.sampleRate * 2, noise = ac.createBuffer(1, n, ac.sampleRate), a = noise.getChannelData(0); for (let i = 0; i < n; i++) a[i] = rnd() * 2 - 1;
  const swell = (g, t, v, up, down) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.exponentialRampToValueAtTime(.0001, t + up + down); };
  const tone = (type, t, f, f2, v, down, to) => { const g = gain(0, to), o = osc(type, f, g); o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + down * .6); swell(g, t, v, .008, down); o.start(t); o.stop(t + down + .05); };
  const hush = (t, type, f, v, up, down, to) => { const g = gain(0, to), fl = ac.createBiquadFilter(), s = ac.createBufferSource(); fl.type = type; fl.frequency.value = f; fl.connect(g); s.buffer = noise; s.loop = true; s.connect(fl); swell(g, t, v, up, down); s.start(t, rnd()); s.stop(t + up + down + .05); };
  const thump = (t, v) => { tone('sine', t, 118, 52, v, .3, out); tone('triangle', t, 190, 80, v * .3, .12, out); };
  const bell = (t, k, v) => { const f = hz(k + 12); for (const to of [out, echo]){ tone('sine', t, f, f, v, 2.6, to); tone('sine', t, f * 2.76, f * 2.76, v * .28, .9, to); } };
  function train(t){ hush(t, 'lowpass', 170, .34, 5, 7, out); for (let i = 0; i < 9; i++) for (const d of [0, .16]) tone('triangle', t + 3 + i * .62 + d, 105, 70, .07 * Math.sin((i + 1) / 10 * Math.PI), .12, out); }
  let beat = 0, bar = 0, ring = 5, rail = 11;   // the next of each: beats, bars, the beat of the next bell and of the next train
  return t => {   // write everything up to t
    for (; t0 + beat * BEAT < t; beat++){
      const at = t0 + beat * BEAT;
      if (beat % 8 === 0){ const r = ROOTS[bar++ % ROOTS.length]; for (const [o, up] of hum) o.frequency.setTargetAtTime(hz(r + up), at, .9); }
      hush(at, 'highpass', 3800, beat % 2 ? .011 : .017, .001, .03, out);
      if (beat % 2 === 0){ thump(at, .42); thump(at + .29, .27); }
      if (beat >= ring){ const k = BELLS[Math.floor(rnd() * BELLS.length)]; bell(at, k, .08); if (rnd() < .4) bell(at + BEAT / 2, k + 1, .055); ring = beat + 3 + Math.floor(rnd() * 5); }
      if (beat >= rail){ train(at); rail = beat + 34 + Math.floor(rnd() * 20); }
    }
  };
}

export function makeMusic(cfg, on){   // cfg(): the settings, on(): is this the place for it
  let ac = null, out = null, write = null, tick = 0, off = 0, playing = false; const been = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
  function check(ev){
    const want = on() && cfg().music && !cfg().muted && cfg().vol * cfg().vm > 0 && !document.hidden && (ac || ev || been()), v = cfg().vol * cfg().vm / 1e4 * .42;
    if (!want){ if (playing){ playing = false; out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(0, ac.currentTime, .2); off = setTimeout(() => { clearInterval(tick); ac.suspend(); }, 1300); } return; }
    if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination); write = compose(ac, out); } catch (e){ ac = null; return; }
    out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(v, ac.currentTime, playing ? .1 : 1.2); if (playing && ac.state === 'running') return;
    playing = true; clearTimeout(off); clearInterval(tick); ac.resume().catch(() => {}); const go = () => write(ac.currentTime + 1.5); go(); tick = setInterval(go, 400);
  }
  addEventListener('click', () => check(true)); addEventListener('keydown', e => { if (e.key !== 'Escape') check(true); }); document.addEventListener('visibilitychange', () => check());
  return {check:() => check(), state:() => ({playing, ac:ac && ac.state})};
}
