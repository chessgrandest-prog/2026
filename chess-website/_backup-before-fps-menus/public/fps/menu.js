import { $, NAMES, BOTS, NO_MOUSE, cfg, mode, net, lsRead, lsWrite, openOnline, openSolo, startSolo, startRange, openPaint, setCfg, showOv, hideOv, playChess, chessNow } from './game.js';
import { openSurvival, againSurvival } from './survival.js';
import { openFfa, againFfa } from './ffa.js';
import { openRecord, tally } from './record.js';
import { fillRules } from './rules.js';
import { openRanked } from './ranked.js';
/* Blunderground, the main screen: a card for every mode, a button for the last one played, and the way to everything else.
   To add a mode: a line in MODES, a picture in fps/menu/<id>.webp (480 by 270, tests/shots.cjs takes them), and played('<id>') where it starts.
   again(): start right away with the choices of last time. Without it, the button opens the same panel as the card. bot: Surprise me may pick it. */
const LAST = 'chessfile.fpslast', SEEN = 'chessfile.fpsseen';
const group = (name, text) => ({name, text, open:k => openFfa(k), again:k => againFfa(k), bot:true, how:() => { const n = lsRead('chessfile.fpsffa', {}).size; return Number.isInteger(n) ? n + ' players, bots fill in' : 'Bots fill in'; }});
const MODES = {
  chess:{name:'Chess', text:'Every capture is a duel.', open:() => openChess(), touch:true, how:() => 'Against the ' + BOTS[cfg.bot].name.toLowerCase() + ' bot'},
  surv:{name:'Survival', text:'Endless pawns, alone or with friends.', open:() => openSurvival(), again:() => againSurvival(), bot:true, how:() => tally().wave ? 'Your best is wave ' + tally().wave : 'Alone'},
  solo:{name:'Just duel', text:'One fight, against a bot or a friend.', open:() => openSolo(), again:() => startSolo(), bot:true, how:() => { const o = lsRead('chessfile.fpsduel', {}); return NAMES[o.me] ? NAMES[o.me] + ' against ' + (NAMES[o.foe] || 'anybody').toLowerCase() : 'Against a bot'; }},
  rank:{name:'Ranked duel', text:'One on one, for a rating. No excuses.', open:() => openRanked(), how:() => 'For a rating'},
  range:{name:'Practice', text:'Targets that never shoot back.', open:() => startRange(), again:() => startRange(), how:() => 'Nobody has to know'},
  ffa:group('Free-for-all', 'Everyone against everyone.'),
  team:group('Team deathmatch', 'Blue against red.'),
  flags:group('Capture the flags', 'Raise them and hold them.'),
  one:group('One shot', 'Snipers only. One hit is enough.'),
  zom:group('Infection', 'Get caught and you join them.')
}, OTHER = {   // no card of their own, they are behind the card of Chess, Just duel and Survival. Play again knows them
  online:{name:'Chess online', open:() => openOnline(false), touch:true, how:() => 'Against a friend'},
  duel:{name:'Duel a friend', open:() => openOnline(true), how:() => 'Online'},
  coop:{...group('Survival with friends', ''), open:() => openFfa('coop')}
};
const modeOf = k => Object.hasOwn(MODES, k) ? MODES[k] : Object.hasOwn(OTHER, k) ? OTHER[k] : null;
export function played(k, friends){ lsWrite(LAST, {k, f:friends ? 1 : 0}); }   // friends: there were real people, so next time you get the lobby first
const last = () => { const o = lsRead(LAST, {}), m = modeOf(o && o.k); return m && (m.touch || !NO_MOUSE) ? {k:o.k, f:!!o.f, m} : null; };
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };

/* ---------- how it works: shown once, and behind its own button ---------- */
const HOW = () => 'You play White on a 3D board. Play normal chess until someone captures: then the two pieces fight it out in first person.\nWin the duel and you take the piece. Lose it and your piece is gone while theirs stays put.\nThere is no check. Win by beating the king in a duel.' + (NO_MOUSE ? '\n\nWithout a mouse, duels are settled by dice. Bigger pieces get better odds.' : '');
const CREDITS = '\n\nModels by Quaternius and Kenney (CC0), the old chess pieces by smartchessguiapp (MIT).';
function startChess(fresh){ if (mode !== 'board' || net) return; const go = () => { lsWrite(SEEN, 1); played('chess'); hideOv(); playChess(fresh); }; if (lsRead(SEEN, 0) || chessNow()) go(); else showOv('How it works', HOW(), 'Play', go, {text:'Back', fn:hideOv}); }

/* ---------- chess: who against. The other half, a real person, is the online window of game.js ---------- */
function openChess(){
  if (mode !== 'board' || net) return; const game = chessNow();
  $('chsP').textContent = game || 'You play White. Capture something, and the two pieces fight it out in first person.'; $('chsGo').textContent = game ? 'Continue' : 'Play'; $('chsNew').hidden = !game;
  $('chsLv').value = cfg.bot; $('chsW').value = cfg.rule; $('chs').hidden = false; $('chsGo').focus({preventScroll:true});
}
const closeChess = () => { $('chs').hidden = true; const c = document.querySelector('[data-m=chess]'); if (c) c.focus({preventScroll:true}); };
function chessReady(){
  for (const k in BOTS) $('chsLv').add(new Option(BOTS[k].name, k)); fillRules($('chsW')); $('chsWL').hidden = NO_MOUSE;
  $('chsLv').onchange = e => { setCfg({bot:e.target.value}); paintMenu(); }; $('chsW').onchange = e => setCfg({rule:e.target.value});
  $('chsGo').onclick = () => { closeChess(); startChess(); }; $('chsNew').onclick = () => { closeChess(); startChess(true); }; $('chsNo').onclick = closeChess;
  $('chsOn').onclick = () => { $('chs').hidden = true; openOnline(false); $('nvMan').focus(); };
  $('nvBot').onclick = () => { const duel = $('nvMan').textContent === 'A friend'; $('nv').hidden = true; if (duel) openSolo(); else openChess(); };
}

/* ---------- the page ---------- */
export function paintMenu(){
  document.body.classList.toggle('calm', cfg.motion === 'off');
  const l = last(), game = chessNow(), go = $('hmGo'), chess = !l || l.k === 'chess'; go.textContent = '';
  go.append(el('small', chess && game ? 'Continue' : l ? 'Play again' : 'Play'), el('b', l ? l.m.name : 'Chess'), el('span', chess && game ? game : l ? l.f ? 'Opens the room first' : l.m.how() : 'Capture it? Shoot for it.'));
  $('hmChess').textContent = game || MODES.chess.text; 
  soundText();
}
const tunes = () => cfg.music && !cfg.muted;
export function soundText(){ $('hmSound').textContent = 'Sound: ' + (cfg.muted ? 'off' : 'on'); $('hmMusic').textContent = 'Music: ' + (tunes() ? 'on' : 'off'); }
function again(){ const l = last(); if (!l || l.k === 'chess') return startChess(); if (l.f || !l.m.again) l.m.open(l.k); else l.m.again(l.k); }
function surprise(){ const was = last(), l = Object.keys(MODES).filter(k => MODES[k].bot && !(was && was.k === k)), k = l[Math.floor(Math.random() * l.length)]; MODES[k].again(k); }
export function menuReady(){
  chessReady();
  const box = $('hmCards'), card = (k, name, text, fn) => { const d = el('div', null, 'hmC'), b = el('button'), im = el('img'), t = el('span'), s = el('small', text); b.type = 'button'; b.dataset.m = k; im.src = 'fps/menu/' + k + '.webp'; im.alt = ''; im.width = 480; im.height = 270; t.append(el('b', name), s); b.append(im, t); b.onclick = fn; d.append(b); box.append(d); return d; };
  for (const k in MODES) if (MODES[k].touch || !NO_MOUSE){
    const d = card(k, MODES[k].name, MODES[k].text, () => MODES[k].open(k)); if (k === 'chess') d.querySelector('small').id = 'hmChess';
  }
  if (!NO_MOUSE) card('any', 'Surprise me', 'Any mode, right now.', surprise); else box.after(el('p', 'Survival, matches and duels need a mouse. They are waiting for you on a computer.', 'hmNo'));
  $('hmGo').onclick = again; $('hmLock').onclick = () => openPaint(); $('mRec').onclick = () => openRecord('stats'); $('hmSound').onclick = () => setCfg({muted:!cfg.muted}); $('hmMusic').onclick = () => setCfg(tunes() ? {music:false} : {music:true, muted:false});
  $('hmHow').onclick = () => showOv('How it works', HOW() + CREDITS, 'Got it', hideOv);
}
