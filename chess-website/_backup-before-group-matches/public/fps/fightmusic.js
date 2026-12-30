/* Blunderground, the music in fights, made here like the one on the main screen (music.js): the same low D, but it runs. How much of it you hear depends on heat, from 0 to 1:
   first only a pulse and the clock, then a bass line, then drums, and at the end a bell that has had enough. The beat gets faster along the way, from 92 to 138 a minute.
   heatOf() works the heat out, writeFight() writes the music into an audio context, a little ahead of time. */
const D = 73.42, hz = n => D * Math.pow(2, n / 12), LINE = [0, 0, 12, 0, 1, 0, 10, 0, 0, 0, 12, 0, 1, 3, 1, -2], ROOTS = [0, 0, -4, 1], TOP = [24, 25, 24, 19];
export function writeFight(ac, out, noise, heat, rnd = Math.random){   // heat(): right now. Returns a function that writes everything up to t
  const low = (f, to, q = .7) => { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; l.Q.value = q; l.connect(to); return l; };
  const tone = (type, t, f, f2, v, down, to) => { if (v < .002) return; const g = ac.createGain(), o = ac.createOscillator(); o.type = type; g.connect(to); o.connect(g); o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + down * .6); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + down); o.start(t); o.stop(t + down + .03); };
  const hit = (t, type, f, v, down) => { if (v < .002) return; const g = ac.createGain(), l = ac.createBiquadFilter(), s = ac.createBufferSource(); l.type = type; l.frequency.value = f; s.buffer = noise; s.connect(l); l.connect(g); g.connect(out); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + down); s.start(t, rnd()); s.stop(t + down + .02); };
  const bass = low(420, out, 3); let next = ac.currentTime + .1, n = 0, h = 0; const part = (a, b) => Math.max(0, Math.min(1, (h - a) / (b - a)));   // how far this layer is in
  const write = t => {
    if (next < ac.currentTime) next = ac.currentTime + .06;
    for (; next < t; n++){
      const to = heat(); h += (to - h) * (to > h ? .06 : .03); const beat = 60 / (92 + 46 * h), at = next, s = n % 16, bar = Math.floor(n / 16), root = ROOTS[bar % 4]; next += beat / 4;
      bass.frequency.setTargetAtTime(300 + 900 * h, at, .2);
      if (s % 8 === 0) tone('sine', at, 112, 46, .3 + .12 * h, .26, out); if (s % 8 === 3) tone('sine', at, 96, 44, .16 * (1 - part(.4, .7)), .2, out);   // the heartbeat
      if (s % 4 === 0 && s % 8) tone('sine', at, 112, 46, .3 * part(.42, .6), .22, out);
      hit(at, 'highpass', 5200, (s % 4 === 2 ? .035 : s % 4 === 0 ? .022 : .016 * part(.3, .55)) * (.6 + .5 * h), .035);   // the clock
      if (s % 8 === 4) hit(at, 'bandpass', 1500, .13 * part(.5, .72), .14);
      if (s % 2 === 0 || h > .55){ const v = .17 * part(.14, .4) * (s % 4 ? .8 : 1); tone('sawtooth', at, hz(LINE[s] + root), hz(LINE[s] + root), v, beat * .3, bass); }
      if (s === 0 && bar % 2 === 0){ const v = .06 * part(.05, .3); for (const u of [0, 7, 12]) tone('triangle', at, hz(root + u), hz(root + u), v, beat * 7, out); }
      if (h > .74 && s % 4 === 2){ const f = hz(TOP[(n >> 2) % 4] + root); tone('triangle', at, f, f, .05 * part(.74, .92), .3, out); }
    }
  }; write.reset = () => { h = 0; }; return write;
}
/* o: what is known about the fight: hp and foe (0 to 1: health left, the lowest that matters), left: seconds until the end, close: how close the score is to being decided, 0 to 1, wave: for Survival, near: how close somebody is */
export function heatOf(o){
  const c = v => Math.max(0, Math.min(1, v)), low = o.hp === undefined ? 0 : c((.75 - o.hp) / .65), foe = o.foe === undefined ? 0 : c((.7 - o.foe) / .6), time = o.left === undefined ? 0 : c((30 - o.left) / 25) * .8, wave = o.wave ? c(.12 + o.wave * .055) : 0;
  return c(Math.max(.1 + low * .5 + foe * .3, time, (o.close || 0) * .95, wave + low * .3));
}
