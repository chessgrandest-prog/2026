import { writeFight } from './fightmusic.js';
/* Blunderground, what an arena sounds like when nobody shoots. All of it is made here, there are no recordings. Each place has a bed (sounds that never stop) and things that happen now and then.
   Next to it, in the same audio context, plays the music of fightmusic.js. Both only during a fight, never in a hidden tab, and each has a volume of its own. */
const PLACES = {
  station:{bed:k => { k.hum(55, .05); k.hum(82.8, .022); k.wind(240, .05, .05); k.wind(2600, .008, .09); }, now:[['beep', 7], ['hiss', 14], ['hull', 23], ['buzz', 17]]},
  graveyard:{bed:k => { k.wind(420, .12, .11); k.wind(900, .035, .23); }, now:[['crow', 13], ['creak', 17], ['bell', 34], ['owl', 21]]},
  rooftop:{bed:k => { k.wind(130, .16, .04); k.wind(620, .045, .13); k.hum(60, .012); }, now:[['car', 5.5], ['horn', 12], ['siren', 33], ['gust', 15]]},
  library:{bed:k => { k.wind(160, .02, .03); }, now:[['tick', 1], ['page', 9], ['cough', 31], ['creak', 23], ['strike', 60]]},
  board:{bed:k => { k.wind(260, .05, .06); k.hum(73.4, .02); }, now:[['tick', 1.2], ['knock', 13], ['creak', 21]]},
  desk:{bed:k => { k.hum(120, .02); k.hum(240.6, .008); k.wind(500, .02, .07); }, now:[['keys', 8], ['page', 13], ['phone', 47], ['cup', 25]]},
  bone:{bed:k => { k.wind(300, .15, .07); k.wind(1200, .025, .19); }, now:[['rattle', 9], ['gust', 13], ['crow', 19], ['howl', 38]]}
};
export function makeAmbience(cfg, info){   // cfg(): the settings. info(): what goes on: {theme, on: a fight is running, heat()}, or null
  let ac = null, noise = null, air = null, tune = null, write = null, place = null, bed = [], next = [], bus = null, timer = 0, asleep = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function start(){
    ac = new (window.AudioContext || window.webkitAudioContext)(); const n = ac.sampleRate * 3; noise = ac.createBuffer(1, n, ac.sampleRate); const a = noise.getChannelData(0); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
    air = ac.createGain(); tune = ac.createGain(); air.gain.value = tune.gain.value = 0; air.connect(ac.destination); tune.connect(ac.destination); write = writeFight(ac, tune, noise, () => { const i = info(); return i && i.heat ? i.heat() : 0; });
  }
  /* what everything is made of */
  const pan = to => { const p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); if (p.pan) p.pan.value = rnd(-.8, .8); p.connect(to || bus); return p; };
  const tone = (type, t, f, f2, v, up, down, to) => { const g = ac.createGain(), o = ac.createOscillator(); o.type = type; o.connect(g); g.connect(to); o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + up + down * .8); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.exponentialRampToValueAtTime(.0001, t + up + down); o.start(t); o.stop(t + up + down + .05); return o; };
  const puff = (type, t, f, f2, v, up, down, to, q = 1) => { const g = ac.createGain(), l = ac.createBiquadFilter(), s = ac.createBufferSource(); l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); if (f2 !== f) l.frequency.exponentialRampToValueAtTime(f2, t + up + down); s.buffer = noise; s.loop = true; s.connect(l); l.connect(g); g.connect(to); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.exponentialRampToValueAtTime(.0001, t + up + down); s.start(t, rnd(0, 2.5)); s.stop(t + up + down + .05); };
  const K = {   // the beds
    hum(f, v){ const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f * 3; o.frequency.value = f; g.gain.value = v; o.connect(l); l.connect(g); g.connect(bus); o.start(); bed.push(o); },
    wind(f, v, slow){ const s = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain(), o = ac.createOscillator(), d = ac.createGain(), e = ac.createGain(); s.buffer = noise; s.loop = true; l.type = 'bandpass'; l.Q.value = .8; l.frequency.value = f; g.gain.value = v; o.frequency.value = slow; d.gain.value = f * .35; e.gain.value = v * .5; s.connect(l); l.connect(g); g.connect(bus); o.connect(d); d.connect(l.frequency); o.connect(e); e.connect(g.gain); s.start(0, rnd(0, 2)); o.start(); bed.push(s, o); }
  };
  let tock = 0;
  const S = {   // what happens now and then, at time t
    beep(t){ const p = pan(), f = [880, 1174, 988][Math.floor(rnd(0, 3))]; for (let i = 0; i < 1 + rnd(0, 3); i++) tone('sine', t + i * .13, f, f, .022, .004, .07, p); },
    hiss(t){ puff('highpass', t, 3400, 2400, .05, .05, .7, pan()); }, hull(t){ const p = pan(); tone('triangle', t, 74, 58, .09, .3, 1.6, p); tone('sine', t + .2, 148, 121, .03, .2, 1.2, p); },
    buzz(t){ const p = pan(); for (let i = 0; i < 4; i++) puff('bandpass', t + i * rnd(.07, .13), 3200, 3200, .05, .002, .04, p, 5); },
    crow(t){ const p = pan(), n = 2 + Math.floor(rnd(0, 3)); for (let i = 0; i < n; i++){ const a = t + i * .34; tone('sawtooth', a, 720, 520, .022, .03, .2, p); puff('bandpass', a, 1500, 1050, .09, .03, .2, p, 4); } },
    creak(t){ const p = pan(); for (let i = 0; i < 9; i++) tone('sawtooth', t + i * .055 + i * i * .004, 260 + i * 16, 230 + i * 16, .014, .003, .03, p); },
    bell(t){ for (const [f, v] of [[196, .07], [392.8, .035], [466, .03], [787, .014]]) tone('sine', t, f, f, v, .006, 4.5, bus); },
    owl(t){ const p = pan(); for (const [d, l] of [[0, .22], [.42, .12], [.6, .5]]) tone('sine', t + d, 390, 350, .05, .05, l, p); },
    car(t){ const p = pan(); if (p.pan){ const s = Math.random() < .5 ? -1 : 1; p.pan.setValueAtTime(-.9 * s, t); p.pan.linearRampToValueAtTime(.9 * s, t + 4); } puff('lowpass', t, 260, 520, .13, 1.7, 2, p); },
    horn(t){ const p = pan(), f = rnd(330, 440); for (let i = 0; i < (Math.random() < .4 ? 2 : 1); i++) for (const k of [1, 1.26]) tone('sawtooth', t + i * .38, f * k, f * k, .009, .02, .26, p); },
    siren(t){ const p = pan(); for (let i = 0; i < 5; i++){ tone('triangle', t + i * 1.1, 600, 950, .013 * Math.sin((i + 1) / 6 * Math.PI) + .002, .3, .3, p); tone('triangle', t + i * 1.1 + .55, 950, 600, .013 * Math.sin((i + 1) / 6 * Math.PI) + .002, .3, .3, p); } },
    gust(t){ puff('bandpass', t, 300, 800, .22, 1.4, 2, pan(), .9); },
    tick(t){ tock = 1 - tock; puff('bandpass', t, tock ? 2500 : 1900, tock ? 2500 : 1900, .085, .001, .035, bus, 6); tone('sine', t, tock ? 420 : 330, 200, .02, .001, .05, bus); },
    page(t){ const p = pan(); puff('highpass', t, 2200, 4200, .035, .12, .2, p); puff('highpass', t + .2, 3000, 1800, .03, .05, .12, p); },
    cough(t){ const p = pan(); for (const d of [0, .27]) puff('bandpass', t + d, 700, 420, .11, .012, .12, p, 1.5); },
    strike(t){ for (let i = 0; i < 3; i++) for (const [f, v] of [[262, .05], [525, .025], [700, .015]]) tone('sine', t + i * 1.3, f, f, v, .005, 2.4, bus); },
    knock(t){ const p = pan(); for (const d of [0, .16]) { puff('lowpass', t + d, 900, 500, .16, .002, .05, p); tone('triangle', t + d, 210, 120, .06, .002, .08, p); } },
    keys(t){ const p = pan(); let a = t; for (let i = 0; i < 6 + rnd(0, 9); i++){ puff('bandpass', a, rnd(1800, 3000), 2000, .04, .001, .025, p, 3); a += rnd(.06, .2); } },
    phone(t){ const p = pan(); for (let i = 0; i < 2; i++) for (let j = 0; j < 9; j++) tone('triangle', t + i * 1.6 + j * .07, j % 2 ? 860 : 680, j % 2 ? 860 : 680, .014, .004, .06, p); },
    cup(t){ const p = pan(); tone('sine', t, 2300, 2280, .03, .001, .35, p); tone('sine', t + .12, 2650, 2630, .018, .001, .25, p); },
    rattle(t){ const p = pan(); for (let i = 0; i < 5; i++) tone('triangle', t + i * .07 + rnd(0, .02), rnd(700, 1150), 520, .04, .001, .05, p); },
    howl(t){ const p = pan(); tone('sine', t, 300, 560, .03, 1, .6, p); tone('sine', t + 1.3, 560, 330, .03, .3, 1.6, p); }
  };
  function settle(theme){   // another place
    for (const o of bed) try { o.stop(); } catch (e){} bed = []; if (bus){ const b = bus; bus = null; b.gain.setTargetAtTime(0, ac.currentTime, .15); setTimeout(() => b.disconnect(), 1200); }
    place = theme; const P = PLACES[theme]; if (!P) return; bus = ac.createGain(); bus.connect(air); P.bed(K); next = P.now.map(([id, gap]) => ({id, gap, t:ac.currentTime + (gap < 2 ? .4 : rnd(.25, 1.1) * gap)}));
  }
  function tick(){
    const i = info(), c = cfg(), on = !!i && i.on && !document.hidden && !c.muted, a = on ? c.vol * c.vb / 1e4 : 0, m = on && c.fmusic ? c.vol * c.vm / 1e4 : 0;
    if (!(a + m)){ if (ac && ac.state === 'running'){ air.gain.setTargetAtTime(0, ac.currentTime, .15); tune.gain.setTargetAtTime(0, ac.currentTime, .3); if (!asleep) asleep = setTimeout(() => { asleep = 0; ac.suspend(); settle(null); write.reset(); }, 1500); } return; }
    if (!ac) try { start(); } catch (e){ return clearInterval(timer); } clearTimeout(asleep); asleep = 0; if (ac.state !== 'running') ac.resume().catch(() => {});
    air.gain.setTargetAtTime(a * .8, ac.currentTime, .3); tune.gain.setTargetAtTime(m * .3, ac.currentTime, .5); if (place !== i.theme) settle(i.theme); const to = ac.currentTime + .45;
    if (a && bus) for (const e of next){ if (e.t < ac.currentTime - 1) e.t = ac.currentTime + .1; while (e.t < to){ S[e.id](Math.max(e.t, ac.currentTime + .02)); e.t += e.gap < 2 ? e.gap : e.gap * rnd(.55, 1.5); } } if (m) write(to);
  }
  timer = setInterval(tick, 150); return {state:() => ({place, on:ac && ac.state, bed:bed.length}), PLACES, S};
}
