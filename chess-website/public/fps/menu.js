import { $, NAMES, BOTS, NO_MOUSE, cfg, mode, net, myName, lsRead, lsWrite, openOnline, openSolo, startSolo, startRange, openPaint, setCfg, showOv, hideOv, playChess, chessNow } from './game.js';
import { openSurvival, againSurvival } from './survival.js';
import { openFfa, againFfa } from './ffa.js'; import { openRun, againRun, runBest } from './obstacle.js';
import { openRecord, tally, sums, askTally } from './record.js';
import { fillRules } from './rules.js';
import { openRanked, rankCard, rankBest, rankAsk } from './ranked.js';
import { campBest } from './bootcamp.js';
import { drillTop, closeDrill } from './drill.js';
import { drawKeys } from './duel-card.js';
import { signIn } from './signin.js';
import { askJobs, jobsReady, paintJobs } from './jobs.js';
import { showGame } from './chess-game.js';
/* Blunderground, the main screen: a card for every mode, a button for the last one played, and the way to everything else.
   To add a mode: a line in MODES, a picture in fps/menu/<id>.webp (480 by 270, tests/shots.cjs takes them), and played('<id>') where it starts.
   in: its group, see GROUPS. how: two lines for "How it works". best: what the card says once there is something to say. The cards arrange themselves, two rows to a group and three from nine on.
   again(): start right away with the choices of last time. Without it, the button opens the same panel as the card. bot: Surprise me may pick it. */
const LAST = 'chessfile.fpslast', SEEN = 'chessfile.fpsseen';
const GROUPS = {chess:'Chess', alone:'Alone', people:'With people'};
const won = (...k) => { const v = sums(...k); return v.n ? 'Won ' + (v.w || 0) + ' of ' + v.n : ''; }, wave = () => Math.max(tally().wave || 0, sums('surv').b || 0);
const group = (name, text, ...how) => ({name, text, in:'people', open:k => openFfa(k), again:k => againFfa(k), bot:true, how, best:k => won(k), last:() => { const n = lsRead('chessfile.fpsffa', {}).size; return Number.isInteger(n) ? n + ' players, bots fill in' : 'Bots fill in'; }});
const MODES = {
  chess:{name:'Chess', text:'Every capture is a duel.', in:'chess', open:() => openChess(), touch:true, last:() => 'Against the ' + (cfg.bot === 'keep' ? 'bot that keeps up with you' : BOTS[cfg.bot].name.toLowerCase() + ' bot'), best:() => { const v = sums('chess'); return chessNow() || (v.n ? 'You won ' + (v.w || 0) + ' of ' + v.n + ' captures.' : ''); },
    how:['Normal chess, but every capture is a fight in first person.', 'Attackers pick the arena. Lose and your piece is gone. Beat the king to win.']},
  surv:{name:'Survival', text:'Endless pawns.', in:'alone', open:() => openSurvival(), again:() => againSurvival(), bot:true, last:() => wave() ? 'Your best is wave ' + wave() : 'Alone', best:() => wave() ? 'Best wave ' + wave() : '',
    how:['Waves of pawns, with an upgrade after each one.', 'Shoot the glowing one first, it is about to promote.']},
  solo:{name:'Just duel', text:'A bot or a friend.', in:'alone', open:() => openSolo(), again:() => startSolo(), bot:true, last:() => { const o = lsRead('chessfile.fpsduel', {}); return NAMES[o.me] ? NAMES[o.me] + ' against ' + (NAMES[o.foe] || 'anybody').toLowerCase() : 'Against a bot'; }, best:() => won('solo', 'duel'),
    how:['One fight without the chess. You pick the piece.', 'After 75 seconds, whoever has more health left wins.']},
  range:{name:'Practice', text:'Start with boot camp.', in:'alone', open:() => openPractice(), again:() => startRange(), last:() => 'Nobody has to know', best:() => drillTop() ? 'Best score ' + drillTop().toLocaleString('en-US') : campBest() ? 'Boot camp in ' + campBest() + ' s' : '',
    how:['Boot camp teaches every key in a minute, with insults.', 'Thirty seconds against the clock, with a best score for every gun.']},
  run:{name:'Obstacle run', text:'You against the clock.', in:'alone', open:() => openRun(), again:() => againRun(), last:() => 'Alone, with a ghost', best:() => runBest(),
    how:['Jump pads, ziplines and rooftops. The clock starts when you do.', 'The ghost next to you is your own best run. Every piece has a trick.']},
  rank:{name:'Ranked duel', text:'No excuses.', in:'people', open:() => openRanked(), last:() => 'For a rating', best:() => rankBest() ? rankCard() : '',
    how:['Against whoever is searching, first to three duels.', 'After five matches you get a rank. Leaving loses.']},
  ffa:group('Free-for-all', 'All against all.', 'Up to eight players, and everybody is an enemy.', 'Kills in a row earn you something nasty.'),
  team:group('Team deathmatch', 'Blue against red.', 'The team with the most kills wins.', 'You can\u2019t hit your own team, however tempting.'),
  flags:group('Capture the flags', 'Raise and hold them.', 'Stand by a flag to raise it. At the top it earns points.', 'They can pull it down, so somebody has to stay.'),
  one:group('One shot', 'Snipers only.', 'A sniper rifle for everybody, and one hit is enough.', 'Look for the glint of a scope, or be found by one.'),
  zom:group('Infection', 'Get caught, join them.', 'It starts with a zombie or two. They climb walls.', 'Whoever they catch joins them. Last one standing wins.'),
  promo:group('Promotion', 'From pawn to king.', 'Everybody starts as a pawn, and kills promote you.', 'Get your kills as the king to win. A shove demotes.'),
  giant:group('Giant queen', 'One huge, all others not.', 'One player is a giant, and the rest hunt her.', 'Whoever hurts her most is the next giant.'),
  hide:group('Hide and Seek', 'Be a chair. Survive.', 'Hiders turn into furniture. Hunters shoot what looks wrong.', 'Shooting real furniture costs the hunters health.'),
  cup:group('Duel cup', 'A bracket. One gets out.', 'Three to eight players. Every pair duels at the same time.', 'Lose and you watch. Everybody watches the final.')
}, OTHER = {   // no card of their own, they are behind the card of Chess, Just duel and Survival. Play again knows them
  online:{name:'Chess online', open:() => openOnline(false), touch:true, last:() => 'Against a friend'},
  duel:{name:'Duel a friend', open:() => openOnline(true), last:() => 'Online'},
  coop:{...group('Survival with friends', ''), open:() => openFfa('coop')}
};
const modeOf = k => Object.hasOwn(MODES, k) ? MODES[k] : Object.hasOwn(OTHER, k) ? OTHER[k] : null;
export function played(k, friends){ lsWrite(LAST, {k, f:friends ? 1 : 0}); }   // friends: there were real people, so next time you get the lobby first
const last = () => { const o = lsRead(LAST, {}), m = modeOf(o && o.k); return m && (m.touch || !NO_MOUSE) ? {k:o.k, f:!!o.f, m} : null; };
const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };

/* ---------- how it works: every mode with its picture and two lines, and the keys ---------- */
const HOW = () => MODES.chess.how.join('\n') + (NO_MOUSE ? '\n\nWithout a mouse, duels are settled by dice. Bigger pieces get better odds.' : '');
const CREDITS = 'Models by Quaternius and Kenney (CC0), the old chess pieces by smartchessguiapp (MIT).';
const list = () => Object.keys(MODES).filter(k => MODES[k].touch || !NO_MOUSE);
function openHow(){
  const box = $('howL'); box.textContent = ''; $('howK').hidden = NO_MOUSE; if (!NO_MOUSE) drawKeys($('howK'));
  for (const k of list()){ const b = el('button'), im = el('img'), t = el('span'); b.type = 'button'; im.src = 'fps/menu/' + k + '.webp'; im.alt = ''; im.width = 480; im.height = 270; t.append(el('b', MODES[k].name), ...MODES[k].how.map(x => el('small', x + ' '))); b.append(im, t); b.onclick = () => { $('how').hidden = true; MODES[k].open(k); }; box.append(b); }
  if (NO_MOUSE) box.append(el('p', 'Without a mouse, duels are settled by dice. Bigger pieces get better odds.')); $('howC').textContent = CREDITS; $('how').hidden = false; $('howNo').focus({preventScroll:true}); $('how').firstElementChild.scrollTop = 0;
}

/* ---------- practice: with orders or without ---------- */
function openPractice(){
  if (mode !== 'board' || net || NO_MOUSE) return; const t = campBest(); $('pracBest').textContent = t ? 'Your best time is ' + t + ' seconds.' : 'You have not been yelled at yet.'; $('pracTop').textContent = drillTop() ? 'Your best is ' + drillTop().toLocaleString('en-US') + ' points.' : 'No score to beat yet.'; $('prac').hidden = false; $('pracCamp').focus({preventScroll:true});
}
const back = (id, card) => { $(id).hidden = true; const c = document.querySelector(card); if (c) c.focus({preventScroll:true}); };
export function menuBack(){   // Escape: closes a panel of this file, and says whether there was one
  if (!$('chs').hidden) closeChess(); else if (!$('drl').hidden){ closeDrill(); openPractice(); } else if (!$('prac').hidden) back('prac', '[data-m=range]'); else if (!$('how').hidden) back('how', '#hmHow'); else return false; return true;
}
function startChess(fresh){ if (mode !== 'board' || net) return; const go = () => { lsWrite(SEEN, 1); played('chess'); hideOv(); playChess(fresh); }; if (lsRead(SEEN, 0) || chessNow()) go(); else showOv('How it works', HOW(), 'Play', go, {text:'Back', fn:hideOv}); }

/* ---------- chess: who against. The other half, a real person, is the online window of game.js ---------- */
function openChess(){
  if (mode !== 'board' || net) return; const game = chessNow();
  $('chsP').textContent = game ? game + ' Color, clock and wounds count from the next new game.' : 'Capture something, and the two pieces fight it out in first person.'; $('chsGo').textContent = game ? 'Continue' : 'Play'; $('chsNew').hidden = !game;
  $('chsLv').value = cfg.bot; $('chsW').value = cfg.rule; showGame($('chsS'), $('chsC'), $('chsH')); $('chs').hidden = false; $('chsGo').focus({preventScroll:true});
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
const cards = {}; let asked = false;
export function paintMenu(){
  document.body.classList.toggle('calm', cfg.motion === 'off');
  const l = last(), game = chessNow(), go = $('hmGo'), chess = !l || l.k === 'chess'; go.textContent = '';
  go.append(el('small', chess && game ? 'Continue' : l ? 'Play again' : 'Play'), el('b', l ? l.m.name : 'Chess'), el('span', chess && game ? game : l ? l.f ? 'Opens the room first' : l.m.last() : 'Capture it? Shoot for it.'));
  for (const k in cards){ const b = MODES[k].best(k); cards[k].textContent = b || (k === 'rank' ? rankCard() : MODES[k].text); cards[k].classList.toggle('best', !!b); }
  $('hmNew').hidden = NO_MOUSE || !!l || !!campBest(); $('hmSign').hidden = !!myName(); soundText();
  if (!asked && myName() && !NO_MOUSE){ asked = true; rankAsk(); askTally().then(paintMenu); askJobs(); } paintJobs();   // your numbers from other computers
}
const tunes = () => cfg.music && !cfg.muted;
export function soundText(){ $('hmSound').textContent = 'Sound: ' + (cfg.muted ? 'off' : 'on'); $('hmMusic').textContent = 'Music: ' + (tunes() ? 'on' : 'off'); }
function again(){ const l = last(); if (!l || l.k === 'chess') return startChess(); if (l.f || !l.m.again) l.m.open(l.k); else l.m.again(l.k); }
function surprise(){ const was = last(), l = Object.keys(MODES).filter(k => MODES[k].bot && !(was && was.k === k)), k = l[Math.floor(Math.random() * l.length)]; MODES[k].again(k); }
export const openMode = k => { const m = modeOf(k); if (m) m.open(k); };   // for the jobs of the day
export function menuReady(){
  jobsReady();
  chessReady();
  for (const g in GROUPS){
    const l = list().filter(k => MODES[k].in === g); if (!l.length) continue;
    const s = el('section', null, 'hmG'), h = el('h2', GROUPS[g]), box = el('div'), n = Math.ceil(l.length / (l.length > 8 ? 3 : 2)); h.id = 'hmG-' + g; s.dataset.g = g; s.setAttribute('aria-labelledby', h.id); s.style.setProperty('--n', n); s.append(h, box); $('hmCards').append(s);
    for (const k of l){ const b = el('button', null, 'hmC'), im = el('img'), t = el('span'); b.type = 'button'; b.dataset.m = k; im.src = 'fps/menu/' + k + '.webp'; im.alt = ''; im.width = 480; im.height = 270; cards[k] = el('small'); t.append(el('b', MODES[k].name), cards[k]); b.append(im, t); b.onclick = () => MODES[k].open(k); box.append(b); }
  }
  $('hmCards').style.gridTemplateColumns = [...$('hmCards').children].map(s => 'minmax(0,' + s.style.getPropertyValue('--n') + 'fr)').join(' ');
  if (NO_MOUSE) $('hmCards').after(el('p', 'Survival, matches and duels need a mouse. They are waiting for you on a computer.', 'hmNo')); $('hmAny').hidden = NO_MOUSE;
  $('hmGo').onclick = again; $('hmAny').onclick = surprise; $('hmNew').onclick = $('pracCamp').onclick = () => { $('prac').hidden = true; startRange(true); }; $('pracFree').onclick = () => { $('prac').hidden = true; startRange(); }; $('pracNo').onclick = $('howNo').onclick = menuBack;
  $('hmLock').onclick = () => openPaint(); $('mRec').onclick = () => openRecord('stats'); $('hmSign').onclick = signIn; $('hmSound').onclick = () => setCfg({muted:!cfg.muted}); $('hmMusic').onclick = () => setCfg(tunes() ? {music:false} : {music:true, muted:false}); $('hmHow').onclick = openHow;
}
