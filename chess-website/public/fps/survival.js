import { heatOf } from './fightmusic.js';
import { $, V3, clamp, NAMES, EXTRA, myGun, gunRow, body, announcer, NO_MOUSE, A, T, player, duel, mode, sfx, HUMAN, MAT, playerUpdate, hurt, breakUp, enterMode, become, modeOver, leaveMode, setBoss, lockPointer, showOv, lsRead, lsWrite, pieceRow, markPick, net, openModes, chunks, PGEO, GEO, seeded } from './game.js';
import { counted } from './rigs.js'; import { jobKill } from './jobs.js'; import { BIGS } from './bigmaps.js'; import { bang } from './gadgets.js'; import { xray } from './streaks.js';
import { openFfa } from './ffa.js'; import { played } from './menu.js';
import { arms, deal, choiceOk, ruleName, fillRules, swaps } from './rules.js'; import { TOSS } from './arms.js';
import { grow, swapKey } from './swap.js'; import { howYouDied, lastFoe } from './hud.js';
import { note, openRecord, runStart, runEnd } from './record.js';
import { PROMOTE, WARN, NEW, LEARN, TWISTS, TWIST_PTS, makePlan, waveOf, crowdOf, spotNear, makeFoe, warn, soak, act, look, stepSoon, burst, setBlow, twistOn, nameOf } from './foes.js';
import { drawPerks, rollDice, rerolls, slower, showPerks, hidePerks, listPerks, boost, onHit, onKill, onWound, saved, safe, step, lured, newWorld, freshOwn, own1, own2, ownKill, bend, butter, setWorld, pets } from './perks.js';
import { dayReady, dayShow, dayStart, daySave, dayEnd } from './daily.js';
/* Blunderground, Survival: you against endless waves of pawns. Your best runs are kept in this browser (chessfile.fpssurv), and on the leaderboard if you are signed in (record.js).
   foes.js has the enemies, the bosses and the twists, perks.js the upgrades, coop.js the same game with friends, daily.js the run of the day.
   accounts/fps.js checks scores with the numbers in waveOf(), SORTS, fell() and cleared(): change them there too.
   Every run has a seed. The same seed gives the same waves, bosses, twists and upgrades, and that is all the run of the day needs. */
export const BREAK = 14, RULES = 2;   // RULES: goes up when old scores can't be compared with new ones any more. 2: new pawns, tricks, twists and many more upgrades
const KEY = 'chessfile.fpssurv', FIT = {kshotgun:{dmg:4.8}, bsniperrifle:{pierce:1}, bhuntingrifle:{pierce:1}, pblunderbuss:{dmg:8}, nsawnoffshotgun:{dmg:8.4}, kroyalmagnum:{pierce:1}};   // slow guns get a little help against a crowd
export const fit = (t, st) => ({...st, ...FIT[t + st.gun.toLowerCase().replace(/[^a-z]/g, '')]});
const runs = l => (Array.isArray(l) ? l : []).filter(x => x && x.s > 0 && NAMES[x.t]).slice(0, 10), arOk = v => v === 'any' || v === 'big' || Object.hasOwn(EXTRA, v) || Object.hasOwn(BIGS, v) ? v : 'any', isBig = k => Object.hasOwn(BIGS, k);
const best = () => { const o = lsRead(KEY, {}) || {}; return {w:choiceOk(o.w), ar:arOk(o.ar), t:typeof o.t === 'string' && 'pnbrqk'.includes(o.t) && o.t.length === 1 ? o.t : 'q', top:runs(o.top), now:runs(o.now), big:runs(o.big)}; };   // top: from before RULES 2. now and big: the small arenas and the big maps

/* ---------- the panel ---------- */
let pick = 'q', built = false, rule = 'all', ar = 'any', tab = 'me';   // rule: which weapons, see rules.js. ar: any small one, any big one, or one of them
const load = () => { const o = best(); pick = o.t; rule = o.w; ar = o.ar; }, keep = () => lsWrite(KEY, {...best(), t:pick, w:rule, ar});
export function againSurvival(){ if (mode !== 'board' || net || NO_MOUSE) return; load(); start(); }   // from the main screen, with the choices of last time
export function arenaMenu(sel){ const g = (label, l) => { const e = document.createElement('optgroup'); e.label = label; for (const [v, t] of l) e.append(new Option(t, v)); sel.append(e); }; g('Small', [['any', 'Surprise me'], ...Object.entries(EXTRA)]); g('Big', [['big', 'Surprise me, but big'], ...Object.keys(BIGS).map(k => [k, BIGS[k].name])]); }
export function openSurvival(to){
  if (mode !== 'board' || net || NO_MOUSE) return; load(); tab = to === 'day' ? 'day' : 'me';
  if (!built){
    built = true; pieceRow('survMe', 'pnbrqk', t => { pick = t; draw(); }); arenaMenu($('survAr')); $('survAr').onchange = e => { ar = arOk(e.target.value); keep(); draw(); }; fillRules($('survW')); $('survW').onchange = e => { rule = e.target.value; keep(); draw(); }; $('survGo').onclick = () => tab === 'day' ? startDay() : start(); $('survLb').onclick = () => { $('surv').hidden = true; openRecord('board', () => openSurvival(tab), tab === 'day' ? 'day' : null); };
    $('survFr').onclick = () => { $('surv').hidden = true; openFfa('coop'); }; $('survNo').onclick = () => { $('surv').hidden = true; openModes(); }; for (const [id, k] of [['survAl', 'me'], ['survDy', 'day']]) $(id).onclick = () => { tab = k; draw(); };
  }
  draw(); $('surv').hidden = false; $('survGo').focus();
}
function line(box, t, cls){ const e = document.createElement('li'); e.append(...[].concat(t)); if (cls) e.className = cls; box.append(e); }
const strong = v => { const b = document.createElement('b'); b.textContent = v; return b; };
function draw(){
  const day = tab === 'day'; $('survAl').setAttribute('aria-checked', !day); $('survDy').setAttribute('aria-checked', day); $('survMine').hidden = day; $('survDay').hidden = !day; $('survGo').disabled = false; $('survGo').textContent = 'Start'; if (day) return dayShow($('survDay'), $('survGo'));
  const o = best(), big = ar === 'big' || isBig(ar), top = big ? o.big : o.now, box = $('survTop'); markPick('survMe', pick); $('survMeT').textContent = body(pick); $('survGun').hidden = rule === 'toss' || rule.startsWith('one:'); $('survW').value = rule; $('survWT').hidden = rule === 'all' || rule === 'guns'; gunRow($('survGun'), pick); $('survAr').value = ar;
  $('survTopT').textContent = big ? 'Your best runs on big maps' : 'Your best runs in this browser'; box.textContent = ''; if (!top.length) line(box, o.top.length && !big ? 'New pawns, new rules, no runs yet.' : 'Nothing yet. The pawns are not impressed.', 'none');
  for (const r of top.slice(0, 3)) line(box, [strong(r.s.toLocaleString()), ' wave ' + r.w + ', ' + NAMES[r.t].toLowerCase() + ', ' + r.k + ' down']); if (o.top.length && !big) line(box, 'Before the pawns learned new tricks: ' + o.top[0].s.toLocaleString() + ', wave ' + o.top[0].w + '.', 'none');
}

/* ---------- a run ---------- */
let G = null, W = null, lastMap = '';
const say = (big, small = '', secs = 2.2) => { $('sayT').textContent = big; $('sayS').textContent = small; $('say').hidden = false; if (G) G.sayT = secs; };
const from = (seed, w, k) => seeded((seed + w * 104729 + k * 1299709) | 0);   // the numbers for one thing in one wave
export const plan = (seed, w) => makePlan(from(seed, 0, 1), {gun:w !== 'toss', swap:swaps(w)});
function pickMap(){ if (ar !== 'any' && ar !== 'big') return ar; const l = Object.keys(ar === 'big' ? BIGS : EXTRA).filter(k => k !== lastMap); return lastMap = l[Math.floor(Math.random() * l.length)]; }
function start(){ keep(); const w = deal(rule), map = pickMap(); begin({w, map, t:pick, g:myGun(pick), seed:Math.floor(Math.random() * 1e9), run:rule === 'all' || rule === 'guns' ? runStart(pick, isBig(map)) : null}); }
async function startDay(){ const d = await dayStart(); if (d && mode === 'board' && !$('surv').hidden) begin(d); }   // d: the same, and day: which one
function begin(o){
  $('surv').hidden = true; played('surv');
  G = {o, day:o.day, plan:plan(o.seed, o.w), wave:0, tw:'', on:false, queue:[], brk:3, score:0, kills:0, combo:0, comboT:0, top:0, spawnT:0, taken:{}, offer:null, clean:true, secs:0, sayT:0, heads:0, bosses:0, twists:0, hudWas:'', shown:-1, big:isBig(o.map)};
  const arm = g => fit(o.t, arms(o.w, o.t, g)); enterMode(survival, {seed:o.seed, theme:o.map, w:o.w}); freshOwn(); become(o.t, 0, 0, 0, {st:arm(o.g), make:arm});
  for (let i = 0, r = G.big ? A.half * .5 : 8; i < 90 && !A.nav.free(player.pos.x, player.pos.z); i++) player.pos.set((Math.random() - .5) * r, 0, (Math.random() - .5) * r);   // the middle can be a statue
  setWorld(W = newWorld({list:[], wave:0, twist:'', real:true, up:() => player.hp > 0 && !duel.over ? [player] : [], on:() => G.on, over:() => !G || duel.over, bite:wound, hit, own:(f, d) => hit(f, d, player, false, 'perk'), tell(){}, say, add:(s, at) => spawn(s, at), seat:() => 0, of:() => player, white:() => HUMAN === 'w', spent(){},
    blow:(x, z, r) => bang(V3(x, .4, z), r), paint:f => f.mesh.traverse(q => { if (q.isMesh && !q.userData.gun && q !== f.mf) q.material = MAT[HUMAN === 'w' ? 'w' : 'b']; })})); setBlow(W.blow);
  chunks(PGEO.p || GEO.p, 14); lockPointer(); hud(); say(G.day ? 'Survival of the day' : ruleName(o.w) || 'Survival', G.day ? 'One try. Everybody gets these pawns. No pressure.' : 'Pawns get promoted if you leave them alone for too long.', 3);
}
function spawn(sort, at){ const [x, z] = at || spotNear(W.up()), f = makeFoe(sort, G.wave, x, z, {boss:G.plan.boss(G.wave), tw:G.tw}); W.list.push(f); return f; }
function wound(p, dmg, f){   // an enemy hurts you
  if (!p.isPlayer || duel.over || safe(p) || p.god) return; dmg = onWound(W, p, dmg, f); if (!(dmg > 0)) return; hurt(p, dmg, f); G.clean = false; if (p.hp <= 0) saved(W, p);
}
function hit(f, dmg, by, head, how){   // you, or something of yours, hurt an enemy. Returns the health it has left
  if (f.dead || duel.over) return 0; if (how) dmg *= soak(f, by, head, how, G.tw); if (!(dmg > 0)) return f.hp;
  if (how === 'perk') f.hp -= f.shieldT > 0 ? dmg * .4 : dmg; else hurt(f, dmg, by); if (f.hp <= 0){ if (!how) counted(player); fell(f, head, how); if (how === 'toss') announcer.speak(TOSS[player.t].die, {rare:45}); } onHit(W, by, f, dmg, how); return f.hp;
}
function fell(f, head, how){   // one of them is down
  f.dead = true; const real = !f.S.extra; G.combo = G.comboT > 0 ? Math.min(8, G.combo + 1) : 0; G.comboT = 3; G.run = G.combo ? (G.run || 1) + 1 : 1; G.top = Math.max(G.top, G.run); if (real){ G.kills++; if (head) G.heads++; }
  if (real) jobKill('surv', how, head);
  if (real) G.score += Math.round((f.S.pts + (head ? 50 : 0)) * (1 + G.combo * .25)); breakUp(f, false, player); gone(f);
  if (f.sort === 'boss'){ setBoss(null); G.bosses++; say(NAMES[f.t] + ' down', 'It was only ever a pawn.'); sfx.down(); } const e = A.half - 1; if (f.sort === 'twin') for (const s of [-.7, .7]) spawn('rush', [clamp(f.pos.x + s, -e, e), f.pos.z]); if (G.tw === 'fuse') burst(W, f);
  ownKill(player); onKill(W, player, f, -f.hp);
}
function gone(f){ A.sc.remove(f.mesh, f.bub); const i = W.list.indexOf(f); if (i >= 0) W.list.splice(i, 1); }
function promote(f){ const at = [f.pos.x, f.pos.z]; gone(f); spawn('queen', at); sfx.alarm(); say('A pawn promoted', 'This one is on you.'); announcer.speak('Promotion', {rare:25}); }

/* ---------- upgrades ---------- */
export const ahead = (pl, w) => pl.boss(w) ? 'Next: a boss. The ' + NAMES[pl.boss(w)].toLowerCase() + ', to be precise.' : pl.twist(w) ? 'Next: ' + TWISTS[pl.twist(w)].name + '. ' + TWISTS[pl.twist(w)].text : NEW[w] ? 'Next: somebody new.' : '';
function offer(not = []){ G.offer = drawPerks(G.taken, player, G.wave, from(G.o.seed, G.wave, 10 + G.rolls), not); if (!G.offer.length) return void (G.offer = null); showPerks(G.offer, G.left, ahead(G.plan, G.wave + 1) || 'Take your time. They wait.'); }
function take(i){
  if (i === G.offer.length && G.left > 0){ G.left--; G.rolls++; sfx.swap(); return offer(G.offer); } const p = G.offer[i]; if (!p) return;
  const l = p.dice ? [p, ...rollDice(G.taken, player, from(G.o.seed, G.wave, 50))] : [p]; for (const q of l){ G.taken[q.id] = (G.taken[q.id] || 0) + 1; grow(player, q); } G.offer = null; hidePerks(); G.brk = Math.min(G.brk, 3); sfx.perk(); if (p.dice) say(l.slice(1).map(q => q.name).join(' and '), 'The dice have spoken.', 2.4); else say(p.name, p.text, 1.6);
}

/* ---------- every frame ---------- */
function hud(){
  const left = W.list.filter(f => !f.S.extra).length + G.queue.length, t = G.wave + '|' + G.score + '|' + left + '|' + G.combo + '|' + (G.comboT > 0); if (t === G.hudWas) return; G.hudWas = t;
  $('scoreT').textContent = G.score.toLocaleString(); $('scoreS').textContent = left ? left + ' left' + (G.combo && G.comboT > 0 ? ', x' + (1 + G.combo * .25) : '') : '';
}
const survival = {
  get leaveText(){ return duel.over ? 'Main screen' : 'Give up'; }, live:() => false, pauseText:() => G.day && !duel.over ? 'The pawns are politely waiting. If you leave, that was your try for today.' : 'The pawns are politely waiting.',
  title:() => G.wave ? 'Wave ' + G.wave + (G.on && G.tw ? ', ' + TWISTS[G.tw].name.toLowerCase() : '') : 'Get ready',
  rivals:f => f.isPlayer ? W.list : [player],
  power:(f, t, head, how) => t.sort ? (how ? 1 : soak(t, f, head, '', G.tw)) * boost(f, t, head, G.comboT > 0 ? G.combo : 0) : 1, aim:(o, d) => bend(player, o, d, W.list),
  strike(f, tgt, dmg, head, how){ if (tgt.isPlayer){ wound(tgt, dmg, f); return tgt.hp; } return hit(tgt, dmg, f, head, how); },
  heat:() => heatOf({hp:player.hp / player.max, wave:G.on ? G.wave : 0}),
  key(n){ if (G.offer) take(n - 1); else swapKey(n - 1); },
  update(dt){
    if (G.tw === 'moon' && G.on) A.moon = T + .2; own1(W, player, dt); playerUpdate(player, dt); own2(W, player, dt); butter(player, dt, G.on && G.tw === 'butter'); G.secs += G.offer ? 0 : dt; G.comboT -= dt; if (G.sayT > 0 && (G.sayT -= dt) <= 0) $('say').hidden = true;
    W.wave = G.wave; W.twist = G.on ? G.tw : ''; stepSoon(W); if (!duel.over) step(W, W.up(), dt); if (!duel.over) pets(W.up(), dt); if (player.hp <= 0) return died();
    if (G.on && !G.queue.length && !W.list.length) cleared();
    if (!G.on){ if (!G.offer){ G.brk -= dt; const s = Math.ceil(G.brk); if (G.brk <= 0) next(); else if (G.wave && s !== G.shown && s <= 3){ G.shown = s; if (!(G.sayT > .4 && s === 3)) say('Wave ' + (G.wave + 1) + ' in ' + s, '', 1.2); } } }   // it waits until you have chosen
    else {
      G.spawnT -= dt; if (G.queue.length && W.list.length < crowdOf(1) && G.spawnT <= 0){ G.spawnT = Math.max(.4, 1.6 - G.wave * .08); spawn(G.queue.shift()); } const late = slower([player]);
      for (const f of [...W.list]){
        if (f.dead) continue; act(W, f, W.lures.length && lured(W, f) || player, dt); if (duel.over) break; if (f.dead) continue; look(f, dt); const age = T - f.born - late;
        if (f.t === 'p' && !f.S.extra){ if (age > PROMOTE - WARN) warn(f); if (age > PROMOTE && W.list.filter(x => x.sort === 'queen').length < 2) promote(f); }
      }
      if (G.big) xray(W.list, !G.queue.length && W.list.length <= 3);   // the last few are hard to find out there
    }
    if (G) hud(); if (player.hp <= 0) died();
  },
  leave(){ save(); leaveMode(); }, stop(){ $('say').hidden = true; hidePerks(); freshOwn(); if (W) W.list = []; }
};
function next(){
  G.on = true; G.wave++; G.tw = G.plan.twist(G.wave); G.queue = waveOf(G.wave, 1, from(G.o.seed, G.wave, 2), G.tw); G.brk = BREAK; G.clean = true; G.spawnT = .4; G.shown = -1; sfx.wave(); if (G.tw) twistOn(G.tw); const b = G.plan.boss(G.wave), n = NEW[G.wave];
  if (G.tw) say(TWISTS[G.tw].name, TWISTS[G.tw].text, 3); else if (b) say('Wave ' + G.wave + ': the ' + NAMES[b].toLowerCase(), LEARN[b], 4); else if (n) say(n[1], n[2], 3.2); else say('Wave ' + G.wave);
}
function cleared(){
  G.on = false; const plus = 200 * G.wave + (G.clean ? 500 : 0) + (G.tw ? TWIST_PTS : 0); if (G.tw){ G.twists++; twistOn(''); } G.score += plus; player.hp = Math.min(player.max, player.hp + player.max * .35); G.brk = BREAK; sfx.perk(); if (G.day) daySave(G);
  say('Wave ' + G.wave + ' cleared', '+' + plus.toLocaleString() + (G.clean ? ', and not a scratch' : ''), 2.5); G.rolls = 0; G.left = rerolls(player); offer();
}

/* ---------- the end ---------- */
function save(){   // returns the place in the list, 0 for none
  if (!G || G.saved || !G.wave) return 0; G.saved = true; if (duel && duel.odd) return 0; const t = G.o.t, dead = player.hp <= 0 ? 1 : 0; note('surv', {n:1, k:G.kills, d:dead, h:G.heads, s:duel.fired, l:duel.landed, t:G.secs, b:G.wave}, {[t]:{k:G.kills, d:dead}}); if (G.day) return void dayEnd(G) || 0; if (!G.score) return 0; runEnd(G.o.run, G);
  const o = best(), l = G.big ? o.big : o.now, r = {s:G.score, w:G.wave, k:G.kills, t, at:Date.now()}; l.push(r); l.sort((a, b) => b.s - a.s); l.length = Math.min(10, l.length); lsWrite(KEY, o); return l.indexOf(r) + 1;
}
export function endCard(o){   // the last picture. o: {tiles: [[value, name], ...], taken, lines: [text, ...]}
  const box = $('ovR'), n = document.createElement('div'); box.textContent = ''; n.className = 'recN'; for (const [v, t] of o.tiles){ const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = v; s.textContent = t; d.append(b, s); n.append(d); } box.append(n);
  const l = listPerks(o.taken); if (l.children.length){ const h = document.createElement('h3'); h.textContent = 'What you picked'; box.append(h, l); } box.hidden = false;
}
export const clock = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function died(){
  const o = best(), l = G.big ? o.big : o.now, was = l[0], far = Math.max(0, ...l.map(r => r.w)), place = save(), g = G, d = duel, by = lastFoe(), acc = d.fired ? Math.round(100 * (d.landed || 0) / d.fired) : 0; modeOver(false); breakUp(player); hidePerks(); $('say').hidden = true; if (g.tw) twistOn('');
  const how = by ? nameOf(by) + ' got you. ' + howYouDied(by, 0) : 'Nobody will admit to it.', gap = was ? was.s - g.score : 0;
  setTimeout(() => { if (duel !== d) return; const fresh = place === 1 && !d.odd;
    showOv(fresh ? 'New high score' : g.day ? 'That was your try' : 'Overrun', g.score.toLocaleString() + ' points, wave ' + g.wave + '.\n' + how + (d.odd ? '\nThis one doesn\u2019t count. You know why.' : g.day ? '' : fresh ? (was ? '\n' + (-gap).toLocaleString() + ' more than your old best.' : '') : was ? '\n' + gap.toLocaleString() + ' points short of your best' + (far > g.wave ? ', and ' + (far - g.wave) + (far - g.wave === 1 ? ' wave' : ' waves') + ' from your deepest run' : '') + '.' : '') + (g.wave <= 2 ? '\nThey were pawns. Just so you know.' : ''),
      g.day ? 'See the board' : 'Again', g.day ? () => { leaveMode(); openSurvival('day'); } : start, {text:g.day ? 'A normal run' : 'Change piece', fn:() => { leaveMode(); openSurvival(); }});
    endCard({tiles:[[g.kills, 'down'], [g.heads, 'headshots'], [acc + '%', 'of shots hit'], [clock(g.secs), 'survived'], [g.top, 'best streak'], ...(g.bosses ? [[g.bosses, g.bosses === 1 ? 'boss' : 'bosses']] : []), ...(g.twists ? [[g.twists, g.twists === 1 ? 'odd wave' : 'odd waves']] : [])], taken:g.taken}); }, 1500);
}
dayReady({plan, draw:() => { if (tab === 'day' && !$('surv').hidden) draw(); }});
