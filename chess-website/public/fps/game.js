import { stepMarks as stepSigns } from './marks.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { THEMES, buildTheme, bake, spaceSky } from './arenas.js';
import { claim as rankOf, codeOk, myCode, named } from './badge.js'; import { jobKill } from './jobs.js';
import { PAINTS, paintById, paintGun, paintClock, gunKey } from './paint.js'; import { buildGun, counted, enough, gotLook, gotPic, gunName, ownRig, popOf, tossOf, sendPics, shotsOf, showOff, shownOff, tidyLook, twirl, myLook } from './rigs.js'; import { clearPops, flashMat, popInto, popping, shotTrail, stepCharms, stepPops } from './trinkets.js'; import { closeRoom, openRoom } from './gunroom.js';
import { makeRecorder, pickView, LEAD, TAIL, RATE } from './killcam.js';
import { buildRoom, makeBoard, woody, BOARDS, FINISHES, PIECES, finishOf, finishNow } from './room.js';
import { MOUSE, settingsPage, crosshair, XSHAPES, KEYS, fullKeys, moreKeys, goodKey, keyName } from './settings.js'; import { DRAWN, goodDrawing } from './drawn-xh.js';
import { STATS, ARMS, ORDER, TOSS, gunNo, power } from './arms.js'; import { arms, deal, choiceOk, ruleOk, ruleName, oneGun, fillRules } from './rules.js'; import { builtGun } from './guns.js';
import { makeSound } from './sound.js';
import { chunks, makeDebris } from './shatter.js';
import { makeNav } from './nav.js';
import { openSurvival } from './survival.js';
import { BIGS } from './bigmaps.js'; import { courseOf } from './courses.js';
import { note, recordReady, toast } from './record.js'; import { chatReady, chatting, hostGot, openChat } from './chat.js';
import { openFfa, ffaJoined, ffaBusy, leaveFfa, openRoomInfo, thaw } from './ffa.js'; import { comeBack, flush as flushLeft } from './takeover.js';
import { drillStart, drillStep, drillDown, drillEnd, drillAgain, drillBack, drillWaits, drillKeys, drillLeft, drilling, openDrill, closeDrill, drillReady, targetMoves, targetsHear } from './drill.js';
import { bitsOf, dressSkin, plainOf, skinOf, someSkin, wear } from './skins.js';
import { goods } from './unlocks.js';
import { equip, floorAt, padStep, carried, use, hint, fireCannon, stepGadgets, busy as gadgetsBusy, stick } from './gadgets.js'; import { SLOW, scopeKey, scopeOff, scopeMag, lens, stepScope, abKeys, aiming, glints } from './scope.js'; import { swapTo, swapKey, swapTurn, spare, canSwap, canToss, kitHud, kitHow } from './swap.js'; import { toss, fly, gloat, model, stepThrows, throwsBusy, botToss } from './throws.js';
import { makeAnnouncer } from './announce.js'; import { makeAmbience } from './ambience.js'; import { heatOf } from './fightmusic.js'; import { replaying, camLive, camDrop, camSkip } from './groupcam.js'; import { MOD, modsReady, stepMods, bent, facing, steady, hits, owed, health } from './mods.js';
import { owned, openTab, lockerReady } from './locker.js'; import { noteWalls, stopSprays, spray, sprayDuel } from './sprays.js';
import { menuReady, paintMenu, menuBack, soundText, played } from './menu.js'; import { drawKeys, duelCard, gunBars } from './duel-card.js'; import { campStart, campStep, campEnd, camping } from './bootcamp.js'; import { signBtn } from './signin.js';
import { freshBadge, rankSetup, rankMsg, rankHello, rankBusy, rankLinked, rankCut, rankReady, rankResult, rankNext, rankLast, rankObject, rankLeave, closeRanked } from './ranked.js';
import { G, CLOCKS, SIDES, chessGameReady, freshGame, plainGame, pack, unpack, sameClock, goodRules, myRules, mySide, healthAt, victimSq, wrote, noteSeen, diceOdds, diceHealth, chanceText, woundText, tapText, mine as myTime, pressClock, theirClock, lastWords, paintGame, askPromo, closePromo, arenaRow, botArena, botThinks, showGame } from './chess-game.js';
import { makeMusic } from './music.js'; import { battle, battleStart, battleStep } from './battle.js';
import { sizeHud, healthHud, aimHud, coolAim, freshLife, hitBy, howYouDied, ago, foeBars, countFrame } from './hud.js'; import { PALS, foeCol, loud } from './colors.js';
import { botThink, aimAt, shaky, loud as noisy, makeKeeper, keeperNow, kept, habit, tipOf, WHO } from './brain.js'; import { shove, knock, act, duckKey, duckNow, duckOff, settle, pose, pace, sprints, slideDir, squash, eyeOf, tauntCam, tauntKey, tauntPick, stepTaunts, dropMoves, flagsOf, takeFlags } from './moves.js'; import { hearAll, spotOf, show as shownNoise, stepShown, dropShown } from './hearing.js';
import { FINISHERS, finisherOk, finisherOf, anyFinisher, playFinisher, stepFinisher, skipFinisher, stopFinisher, seekFinisher, finishing, finishRunning, finisherFov } from './finishers.js';
/* FPS Chess. Chess rules come from chess-core.js (your site's engine); this file is the 3D board and the duels.
   arenas.js: the themed arenas. bigmaps.js: the big ones, only for free-for-all and teams. paint.js and paint-art.js: weapon colours. rigs.js: how everybody's guns look, trinkets.js: charms, shots and kill effects, gunroom.js: the page where you change yours. killcam.js: remembers the end of a duel.
   room.js: the study around the board, the board and the colors of the pieces. settings.js: the settings page and the crosshair.
   chess-game.js: what a game of chess has on top of the usual rules: wounds, the clock, the list of moves, choosing a promotion and an arena. chess-brain.js: how the bot plays, chess-odds.js: who wins which duel, measured.
   arms.js: the numbers of every weapon, guns.js: the shapes of the ones without a model file. gadgets.js: jump pads, ziplines, cannons. streaks.js: what kills in a row get you. announce.js: the voice. sound.js: sounds. shatter.js: pieces that break. nav.js: how bots find their way.
   menu.js: the main screen, battle.js: the fight behind it. signin.js: the way to the main site and back. duel-card.js: the card before a duel, the keys as icons, the bars that compare guns. bootcamp.js: Practice with orders.
   finishers.js: how a match ends, finish-fx.js: what those are made of, locker.js: the page where you pick guns, paint and finishers.
   brain.js: how bots fight, and what they are like. moves.js: crouch, slide, shove and taunt. hearing.js: what you hear of the others.
   groupcam.js: the killcam in group matches. fightmusic.js and ambience.js: the music in fights, and what an arena sounds like.
   hud.js: what is on the screen in a fight, colors.js: the colors of teams and enemies.
   survival.js and ffa.js: the modes without chess. coop.js: Survival with friends, zombies.js: Infection, cup.js: the Duel cup, watch.js: the camera of somebody who watches. obstacle.js: the Obstacle run, with courses.js, courselist.js (shared with the server) and ghosts.js. They use the parts of this file listed in the export at the bottom. */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let home = false, toHome = false, show = null, inside = false;   // the main screen, see further down
let HUMAN = 'w', A = null;   // A: the arena, while there is one
const calm = matchMedia('(prefers-reduced-motion: reduce)'), setP = $('set');
const NAMES = {p:'Pawn', n:'Knight', b:'Bishop', r:'Rook', q:'Queen', k:'King'};

const canvas = $('c');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
const cam = new THREE.PerspectiveCamera(60, 1, 0.05, 160);
cam.rotation.order = 'YXZ';
let stale = 2;   // frames that still have to be drawn. The loop draws only when something changed, so a board nobody touches costs nothing
const redraw = () => { stale = 2; };
let slow = 1, slowB = 1, still = false;    // on Auto: how far duels and the board were turned down, and whether the fire stopped, because this computer could not keep up
const SLOW_MS = 25, SLOW_MIN = .55;
function pixels(){   // how sharp to draw
  const full = Math.min(devicePixelRatio || 1, 2);
  if (demo) return cfg.gfx === 'sharp' ? full : Math.min(full, cfg.gfx === 'fast' ? .65 : 1);
  if (show && setP.hidden) return Math.min(full, cfg.gfx === 'sharp' ? 1.5 : 1) * show.q;
  return cfg.gfx === 'sharp' ? full : !A ? (cfg.gfx === 'fast' ? Math.min(full, 1) : full * slowB) : cfg.gfx === 'fast' ? Math.min(full, 1) * .65 : full * slow;
}
function resize(){ renderer.setPixelRatio(pixels()); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); shiftView(); sizeHud(); redraw(); }
addEventListener('resize', resize);
canvas.addEventListener('webglcontextrestored', redraw); document.addEventListener('visibilitychange', redraw);

/* ---------- settings (kept in this browser) ---------- */
const SETKEY = 'chessfile.fpsset', BOARD_FOV = 48, LOOK = .0022;   // LOOK: radians per mouse count at sensitivity 1
const SITE = (() => { try { const o = JSON.parse(localStorage.getItem('chessfile.settings')) || {}; return [o.light, o.dark]; } catch (e){ return []; } })(), hex = (v, d) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d;
const VIEW = {tilt:.8, zoom:13.2};   // how the camera looks at the board: the angle in radians and the distance
const SETV = 3;   // which defaults a saved set of settings has seen, see cleanSet
const SET_DEF = {sens:1, invert:false, fov:75, vol:100, vg:100, va:100, vm:100, vb:70, vs:100, muted:false, music:true, fmusic:true, seen:false, map:true, chold:'hold', bot:'normal', marks:true, killcam:true, chat:true, typed:'all', badge:true, shake:true, sway:true, hud:100, perf:false, full:false, pal:'usual', ca:'#5aa9e6', cb:'#e8604f', ce:'#ff4b3a', voice:true, rule:'all', zhold:'hold', rclick:'scope', zs:100, gfx:'auto', arena:'any', side:'w', clock:'off', wound:false, look:{}, fini:'any', finw:'end', sprays:true, skins:true, guns:'000000',   // guns: which gun each piece carries, see ORDER in arms.js. vb: what an arena sounds like, vs: steps and reloads of the others, seen: marks for them on the screen, fmusic: music in fights, chold: is crouch held or a switch
  xk:'ring', xs:18, xg:0, xw:2, xd:3, xa:75, xo:false, xc:'#ffffff', xp:DRAWN, xr:true, xe:true, keys:KEYS, keys2:{shove:'MouseMiddle'},   // xr: the crosshair opens when you shoot, xe: it changes color over an enemy. keys2: a second key for some actions
  bg:'study', board:'mat', bl:hex(SITE[0], '#dfeaf2'), bd:hex(SITE[1], '#5f86a8'), fin:'set', pw:'#f2f2f2', pb:'#30343c', set:'club', letters:true, trophies:true, dots:true, lastmv:true, light:100, motion:'auto', home:'fight', shadows:true, ...VIEW};
const SET_LIM = {sens:[.01, 8], zs:[30, 200], fov:[50, 100], vol:[0, 100], vg:[0, 100], va:[0, 100], vm:[0, 100], vb:[0, 100], vs:[0, 200], hud:[70, 150], xs:[8, 64], xg:[0, 40], xw:[1, 8], xd:[0, 12], xa:[20, 100], light:[60, 160], tilt:[.12, 1.45], zoom:[7, 20]};
const XCOL = {white:'#ffffff', green:'#5dff7a', cyan:'#4de8ff', yellow:'#ffe94d', pink:'#ff7ae0'};   // how older versions saved the crosshair color
// lv: chess strength, spr: extra aim error, see: seconds before it shoots, rate: multiplies the gap between shots, strafe: sideways speed, lag, settle, wit: see brain.js, elo: used for the unofficial rating
const BOTS = {
  easy:{name:'Easy', lv:LEVELS[0], spr:.08, see:.8, rate:1.5, strafe:.5, lag:.33, settle:.5, wit:.2, elo:900},
  normal:{name:'Normal', lv:LEVELS[1], spr:.035, see:.35, rate:1, strafe:.8, lag:.23, settle:.42, wit:.55, elo:1200},
  hard:{name:'Hard', lv:{depth:3, q:4, noise:0}, spr:.02, see:.22, rate:.82, strafe:.95, lag:.16, settle:.3, wit:.85, elo:1500},
  nightmare:{name:'Nightmare', lv:{depth:4, q:3, noise:0}, spr:.007, see:.1, rate:.65, strafe:1.1, lag:.08, settle:.18, wit:1, elo:1800}
};
BOTS.keep = makeKeeper(BOTS, Object.values(BOTS).map(b => b.lv));   // the one that keeps up with you
function cleanSet(o){   // anything missing or damaged goes back to its default
  const r = Object.assign({}, SET_DEF); if (!o || typeof o !== 'object') return r;
  for (const k in SET_LIM) if (typeof o[k] === 'number' && isFinite(o[k])) r[k] = clamp(o[k], ...SET_LIM[k]);
  for (const k of ['invert', 'muted', 'music', 'fmusic', 'seen', 'marks', 'killcam', 'chat', 'badge', 'shake', 'sway', 'map', 'perf', 'full', 'xr', 'xe', 'voice', 'sprays', 'skins', 'xo', 'letters', 'trophies', 'dots', 'lastmv', 'shadows']) if (typeof o[k] === 'boolean') r[k] = o[k];
  for (const k of ['bl', 'bd', 'pw', 'pb', 'xc', 'ca', 'cb', 'ce']) r[k] = hex(o[k], r[k]);
  if (Object.hasOwn(XCOL, o.xc)) r.xc = XCOL[o.xc]; if (goodDrawing(o.xp)) r.xp = o.xp;
  for (const [k, list] of [['xk', XSHAPES], ['board', BOARDS], ['fin', FINISHES], ['bg', {study:1, plain:1}], ['set', PIECES], ['motion', {auto:1, on:1, off:1}], ['home', {fight:1, still:1, board:1}], ['pal', PALS]]) if (Object.hasOwn(list, o[k])) r[k] = o[k]; r.fin = finishNow(o.fin, r.set);
  r.keys = fullKeys(o.keys); r.keys2 = moreKeys(o.keys2, r.keys); if (!(o.v >= 3) && ![...Object.values(r.keys), ...Object.values(r.keys2)].includes('MouseMiddle')) r.keys2.shove = 'MouseMiddle';   // once: the middle button shoves too
  if (!(o.v >= 2)){ if (o.fov === 60) r.fov = 75; if (typeof o.shake === 'boolean') r.sway = o.shake; } r.v = SETV;   // saved before 75 was where everybody starts, and when one switch did both sway and shake
  if (Object.hasOwn(BOTS, o.bot)) r.bot = o.bot; if (['all', 'team', 'off'].includes(o.typed)) r.typed = o.typed;
  if (['auto', 'sharp', 'fast'].includes(o.gfx)) r.gfx = o.gfx; if (o.zhold === 'toggle') r.zhold = o.zhold; if (o.chold === 'toggle') r.chold = o.chold; if (o.rclick === 'ability') r.rclick = o.rclick;
  r.rule = choiceOk(o.rule); if (Object.hasOwn(SIDES, o.side)) r.side = o.side; if (Object.hasOwn(CLOCKS, o.clock)) r.clock = o.clock; r.wound = o.wound === true;   // for the next game of chess: your color, the clock, wounds that last
  if (o.arena === 'station' || Object.hasOwn(THEMES, o.arena)) r.arena = o.arena;
  r.look = tidyLook(o.look || o.paint); if (finisherOk(o.fini)) r.fini = o.fini; if (['all', 'off'].includes(o.finw)) r.finw = o.finw;   // fini: your finisher, finw: when anybody's are shown
  if (typeof o.guns === 'string' && o.guns.length === 6) r.guns = [...ORDER].map((t, i) => gunNo(t, +o.guns[i])).join('');
  return r;
}
let cfg = cleanSet((() => { try { return JSON.parse(localStorage.getItem(SETKEY)); } catch (e){ return null; } })());
let easiest = BOTS[cfg.bot].elo;   // the weakest bot faced in this game, so turning it down for the last duel does not pay

/* ---------- piece models (lathe profiles, no model files) ---------- */
const PROF = {
  p:[[0,0],[.34,0],[.34,.08],[.2,.16],[.13,.4],[.22,.46],[.22,.52],[.14,.58],[.2,.66],[.18,.76],[.1,.82],[0,.84]],
  r:[[0,0],[.38,0],[.38,.1],[.26,.18],[.24,.62],[.34,.68],[.34,.88],[0,.88]],
  b:[[0,0],[.36,0],[.36,.08],[.2,.16],[.14,.5],[.25,.58],[.2,.82],[.08,1],[0,1.04]],
  q:[[0,0],[.38,0],[.38,.08],[.22,.16],[.15,.62],[.3,.72],[.34,.92],[.2,.88],[.1,.98],[.1,1.1],[0,1.14]],
  k:[[0,0],[.4,0],[.4,.08],[.24,.16],[.16,.66],[.3,.8],[.27,1],[0,1]],
  n:[[0,0],[.36,0],[.36,.08],[.22,.16],[.2,.4],[0,.4]]
};
const GEO = {};
for (const k in PROF) GEO[k] = new THREE.LatheGeometry(PROF[k].map(([r, y]) => new THREE.Vector2(r, y)), 24);
const plainShade = g => { if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };   // the tournament set has its shading in its corners. Shapes without it need white there
for (const k in GEO) plainShade(GEO[k]);
const MAT = {w:new THREE.MeshStandardMaterial({vertexColors:true}), b:new THREE.MeshStandardMaterial({vertexColors:true})}; woody(MAT.w); woody(MAT.b);
function finish(){   // the colors of the two sides
  const f = finishOf(cfg);
  for (const k of ['w', 'b']){ const m = MAT[k]; m.color.set(f.own ? cfg[k === 'w' ? 'pw' : 'pb'] : f[k]); m.roughness = f.rough; m.metalness = f.metal || 0; m.envMapIntensity = f.metal ? 1.7 : 1.25; m.userData.grain.value = f.grain || 0; }
}
/* ---------- model files (CC0 / MIT, see fps/models/LICENSES.txt); anything that fails to load falls back to the built-in shapes ---------- */
const MODELS = {guns:{}, env:{}}, PGEO = {}, PH = {p:.84, n:.88, b:1.04, r:.88, q:1.14, k:1.2}, SETS = {};   // PGEO: the shapes in use, SETS: the ones already downloaded
const DUEL_H = {p:1.5, n:1.6, b:1.8, r:1.7, q:1.9, k:2.0};   // how tall each piece stands in a duel (metres)
const fit = o => { const b = new THREE.Box3().setFromObject(o), c = b.getCenter(V3()), w = new THREE.Group(); o.position.set(-c.x, -b.min.y, -c.z); w.add(o); w.userData.size = b.getSize(V3()); return w; };
const ld = new GLTFLoader(), KEY = {pawn:'p', knight:'n', bishop:'b', rook:'r', queen:'q', king:'k'};
let setWant = '';
function loadSet(name){   // the shapes of the pieces, see PIECES in room.js. A set is only downloaded by people who pick it
  setWant = name;
  const use = () => { if (setWant !== name) return; if (SETS[name]) for (const t in SETS[name]){ PGEO[t] = SETS[name][t]; PH[t] = PGEO[t].boundingBox.max.y; } setReady = true; finish(); if (mode === 'board'){ setScene(); if (!tweens.length) sync(null, lastMv); } };
  if (SETS[name]) return use();
  ld.load('fps/models/' + PIECES[name].file + '.glb', g => {
    const q = {}, tips = {}; g.scene.traverse(o => {
      const t = o.isMesh && KEY[o.name.toLowerCase().replace('_tip', '')]; if (!t) return; const s = o.geometry, n = new THREE.BufferGeometry(); n.setIndex(s.index);
      for (const k of ['position', 'normal', 'color']){ const a = s.attributes[k]; if (!a) continue; const f = new Float32Array(a.count * 3), m = k === 'position' ? o.scale.x : 1; for (let i = 0; i < a.count; i++){ f[i * 3] = a.getX(i) * m; f[i * 3 + 1] = a.getY(i) * m; f[i * 3 + 2] = a.getZ(i) * m; } n.setAttribute(k, new THREE.BufferAttribute(f, 3)); }   // stored small, unpacked here
      if (!n.attributes.normal) n.computeVertexNormals(); plainShade(n); n.computeBoundingBox(); n.computeBoundingSphere(); n.userData.keep = true; (/_tip/i.test(o.name) ? tips : q)[t] = n;
    });
    for (const t in tips) if (q[t]) q[t].userData.tip = tips[t];
    SETS[name] = q; use();
  }, undefined, use);
}
{
  const get = (url, fn) => ld.load(url, g => { try { fn(g.scene); } catch (e){} }, undefined, () => {});
  for (const t of 'pnbrqk') get('fps/models/guns/' + t + '.glb', sc => {
    sc.traverse(o => { const c = o.isMesh && o.material && o.material.color; if (c && !o.material.map && c.r > .9 && c.g > .9 && c.b > .9) o.material = new THREE.MeshStandardMaterial({color:0x2f343c, metalness:.6, roughness:.4}), o.material.userData.plain = true; });
    MODELS.guns[t] = sc;
  });
  // the kit's pictures were left out to keep the page light, so its metals get their colours here. Shared, so they can be joined
  const METAL = Object.fromEntries([['MI_Trim_01', 0x2f3744], ['MI_Trim_02', 0x74808f], ['MI_Trim_03', 0x515d6e], ['MI_Trim_03_Dark', 0x232933], ['MI_Decal_Red', 0xc8432f]].map(([n, c]) => [n, new THREE.MeshStandardMaterial({color:c, metalness:.25, roughness:.55, side:THREE.DoubleSide})]));
  const E = {plate:'Platform_DarkPlates', plate2:'Platform_Metal2', wall:'WallAstra_Straight', crate:'Prop_Crate4', column:'Column_Pipes', barrel:'Prop_Barrel_Large', computer:'Prop_Computer'};
  for (const k in E) get('fps/models/env/' + E[k] + '.gltf', sc => { sc.traverse(o => { if (o.isMesh && METAL[o.material.name]) o.material = METAL[o.material.name]; }); MODELS.env[k] = fit(sc); });
}
function gunModel(t, paint = 'factory', st = STATS[t]){   // paint: a paint, or a rig (rigs.js). st: the numbers of the gun it carries
  if (st.none){ const h = new THREE.Group(), q = model(t, tossOf(paint, t)); q.scale.setScalar(t === 'r' ? .2 : t === 'k' ? .6 : t === 'b' ? .9 : .6); if (t === 'b') q.rotation.x = .5; h.add(q); return h; }   // throwables only: that is what it holds
  const key = gunKey(t, st); if (st.from) t = st.from; const g = new THREE.Group(), own = st.id && builtGun(st.id), src = own || MODELS.guns[t];
  if (src){ const m = own || src.clone(true); if (!own) m.scale.setScalar(st.g[2]); if (paint && paint.look) return buildGun(m, key, paint); g.add(paintById(paint).id === 'factory' ? m : paintGun(m, key, paint)); }
  else g.add(new THREE.Mesh(new THREE.BoxGeometry(...st.g), new THREE.MeshStandardMaterial({color:0x2b2f36, roughness:.5})));
  return g;
}
function makePiece(ch){
  const t = ch.toLowerCase(), m = MAT[ch === t ? 'b' : 'w'], g = new THREE.Group();
  if (PGEO[t]){ const o = new THREE.Mesh(PGEO[t], m); o.castShadow = o.receiveShadow = true; g.add(o); const tip = PGEO[t].userData.tip; if (tip) g.add(new THREE.Mesh(tip, MAT[ch === t ? 'w' : 'b'])); return g; }   // tip: the bit on top in the other side's color, laid over the piece
  g.add(new THREE.Mesh(GEO[t], m));
  const box = (w, h, d, x, y, z, rx = 0) => { const o = new THREE.Mesh(plainShade(new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); };
  if (t === 'k'){ box(.08, .3, .08, 0, 1.15, 0); box(.24, .08, .08, 0, 1.18, 0); }
  if (t === 'n'){ box(.26, .5, .4, 0, .66, .02, -.35); box(.2, .2, .3, 0, .88, -.24, -.35); }
  return g;
}

/* ---------- the 3D board ---------- */
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;   // nothing but the pieces moves, so shadows are worked out again only when one does
const plainS = new THREE.Scene(); let bScene = plainS, room = null, setReady = false, lastMv = null;   // plainS: just the board, in front of the background from the main site
plainS.add(new THREE.HemisphereLight(0xfff6e6, 0x2a313b, 1.35));
{ const sun = new THREE.DirectionalLight(0xffffff, 1.9); sun.position.set(4, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; Object.assign(sun.shadow.camera, {left:-7, right:7, top:7, bottom:-7, near:2, far:22}); plainS.add(sun); }
const sqPos = i => V3((i & 7) - 3.5, .1, (i >> 3) - 3.5);
const boardG = new THREE.Group(), boardM = makeBoard(renderer.capabilities.getMaxAnisotropy()), tiles = new THREE.Group(), piecesG = new THREE.Group(), lostG = new THREE.Group(), hints = new THREE.Group();
boardG.add(boardM, tiles, piecesG, lostG, hints); plainS.add(boardG);
const TILE = new THREE.PlaneGeometry(1, 1), HMAT = {};
const hmat = (c, o) => HMAT[c + o] || (HMAT[c + o] = new THREE.MeshBasicMaterial({color:c, transparent:true, opacity:o, depthWrite:false}));
function lay(g, geo, i, col, op, y = .104){ const m = new THREE.Mesh(geo, hmat(col, op)); m.rotation.x = -Math.PI / 2; m.position.copy(sqPos(i)); m.position.y = y; g.add(m); return m; }
const hoverM = lay(boardG, new THREE.RingGeometry(.6, .7, 4, 1, Math.PI / 4), 0, 0xffd98a, .9, .108); hoverM.visible = false;
const envs = {};
function envOf(k){   // what polished pieces reflect: the study, or a plain bright room
  if (envs[k]) return envs[k]; const pm = new THREE.PMREMGenerator(renderer); let s = room && room.sc;
  if (k === 'study'){ s.position.y = -4; s.updateMatrixWorld(true); envs[k] = pm.fromScene(s, .02, .1, 160).texture; s.position.y = 0; s.updateMatrixWorld(true); }
  else { s = new THREE.Scene(); s.background = new THREE.Color(0x59626e); for (const [x, y, z, w, h, v] of [[0, 9, 0, 7, 7, 5], [-9, 3, 3, 4, 9, 3], [9, 2, -4, 4, 9, 1.6]]){ const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color:new THREE.Color(v, v * .96, v * .9), side:THREE.DoubleSide})); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); } envs[k] = pm.fromScene(s, .03).texture; }
  pm.dispose(); return envs[k];
}
function setScene(){   // the study or the plain background, whichever is picked
  const study = cfg.bg === 'study' && setReady;
  if (study && !room){ boardG.removeFromParent(); try { room = buildRoom(PGEO); } catch (e){ console.error(e); cfg.bg = 'plain'; return setScene(); } }
  bScene = study ? room.sc : plainS; bScene.add(boardG); if (study) room.light(cfg.light / 100);
  plainS.background = cfg.bg === 'study' && !setReady ? new THREE.Color(0x0b0806) : null; $('blBg').hidden = cfg.bg === 'study';   // dark for the moment it takes to load
  dressBoard(); if (setReady){ boardG.visible = false; const e = envOf(study ? 'study' : 'plain'); boardG.visible = true; if (MAT.w.envMap !== e){ MAT.w.envMap = MAT.b.envMap = e; MAT.w.needsUpdate = MAT.b.needsUpdate = true; } }
  finish(); (study ? room.lamp : plainS.children[1]).castShadow = cfg.shadows; reshade();
}
let boardWas = '';
function dressBoard(){
  const b = BOARDS[cfg.board], d = b.own ? {light:cfg.bl, dark:cfg.bd, edge:cfg.bl, ink:cfg.bd} : b, k = JSON.stringify([d, cfg.letters]);
  if (k !== boardWas){ boardWas = k; boardM.userData.paint(d, cfg.letters, 2048); }
  if (room){ const drop = boardM.userData.lift - .075; for (const o of room.sc.children) if (o !== boardG) o.position.y = -drop; }   // a wooden board is thicker, so the table sits lower
}
const reshade = () => { renderer.shadowMap.needsUpdate = true; redraw(); };
const orb = {yaw:0, pitch:cfg.tilt, dist:cfg.zoom}, eye = {...orb, sway:1};   // orb: where the camera should be, eye: where it is
const swaying = () => moving() && (home || (!ply && !started)), WIDE = 1.5; let started = false;
function camBoard(){
  const s = eye.sway, t = performance.now() / 1000, yaw = eye.yaw + s * Math.sin(t * .13) * .55, pitch = Math.max(.12, eye.pitch - s * .2), far = Math.min(eye.dist * Math.max(1, WIDE / cam.aspect * .82) * (cam.view && cam.view.enabled ? 1.2 : 1), 30) + s * 3;   // a tall narrow window needs more distance to fit the board
  cam.position.set(Math.sin(yaw) * Math.cos(pitch) * far, Math.sin(pitch) * far, Math.cos(yaw) * Math.cos(pitch) * far);
  cam.lookAt(0, .2 + 1.2 * Math.cos(pitch), 0); if (room) room.shade.visible = cam.position.y < 17;
}
function easeEye(dt){   // the camera glides instead of jumping. True while it is still on its way
  const k = calm.matches ? 1 : 1 - Math.exp(-13 * dt), q = swaying() ? 1 : 0; let far = Math.abs(eye.sway - q);
  eye.sway += (q - eye.sway) * (calm.matches ? 1 : 1 - Math.exp(-2.6 * dt)); if (Math.abs(eye.sway - q) < .002) eye.sway = q;
  for (const a of ['yaw', 'pitch', 'dist']){ const d = orb[a] - eye[a]; far = Math.max(far, Math.abs(d)); eye[a] = Math.abs(d) < .0005 ? orb[a] : eye[a] + d * k; }
  return far > 0;
}
const moving = () => bScene !== plainS && cfg.motion !== 'off' && !(cfg.motion === 'auto' && (still || calm.matches));
function shiftView(){   // with the settings open, the board moves into the part of the window that is left
  const w = !setP.hidden && innerWidth > 1000 ? setUI.width() : 0; $('duel').style.setProperty('--sw', w + 'px');
  if (w) cam.setViewOffset(innerWidth, innerHeight, -w / 2, 0, innerWidth, innerHeight); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
  redraw();
}
let viewT = 0; const keepView = () => { clearTimeout(viewT); viewT = setTimeout(() => setCfg({tilt:orb.pitch, zoom:orb.dist}), 400); };
const tweens = [];
function tween(o, a, b, d, up){ o.position.copy(a); tweens.push({o, a, b, t:0, d, up:up || .35}); }
function stepTweens(dt){
  for (let i = tweens.length - 1; i >= 0; i--){
    const w = tweens[i]; w.t += dt; const k = Math.min(w.t / w.d, 1), e = k * k * (3 - 2 * k);
    w.o.position.lerpVectors(w.a, w.b, e); w.o.position.y += Math.sin(Math.PI * k) * w.up;
    if (k >= 1) tweens.splice(i, 1);
  }
}

/* ---------- chess flow ---------- */
let S = initial(), mode = 'board', busy = false, sel = -1, over = false;
let net = null, peer = null, oppReady = false, sendT = 0;   // online game (null when playing the bot). net.c is the connection, null while the opponent is away
let ply = 0, rateText = '';   // turns played, and the rating change shown when an online game ends
const pmoves = s => genPseudo(s).filter(m => !m.promo || m.promo === 'q' || G.r.n);   // no check rules: a king can be captured in a duel
const status = t => { $('status').textContent = t; };
function sync(m, mark = m){   // m: the move to show, mark: the move to highlight
  piecesG.clear(); tweens.length = 0; lastMv = mark || null; reshade(); if (m) sfx.move();
  for (let i = 0; i < 64; i++){
    const ch = S.b[i]; if (!ch) continue;
    const g = makePiece(ch), t = ch.toLowerCase(), side = (i & 7) < 4 ? -1 : 1; g.rotation.y = (ch === t ? Math.PI : 0) + (t === 'n' ? (ch === t ? side : -side) * -.75 : t === 'b' ? side * 1.35 : 0);   // turned a little, so you can tell what they are
    g.position.copy(sqPos(i)); g.userData.sq = i; piecesG.add(g); const hp = healthAt(i); if (hp < 1) g.add(woundBar(hp, PH[t]));
    if (m && m.to === i) tween(g, sqPos(m.from), sqPos(i), t === 'n' ? .4 : .32, t === 'n' ? 1.1 : .35);
  }
  layTiles(); trophies();
}
const WBAR = {};
function woundBar(h, top){   // floats over a wounded piece: how much health it would start a duel with
  const k = Math.round(h * 20), m = WBAR[k] = WBAR[k] || (() => {
    const c = document.createElement('canvas'); c.width = 96; c.height = 20; const x = c.getContext('2d'); x.fillStyle = '#0a0f18'; x.fillRect(0, 0, 96, 20); x.fillStyle = '#ffffff30'; x.fillRect(4, 4, 88, 12); x.fillStyle = k < 11 ? '#ff5a45' : k < 16 ? '#ffb03a' : '#7bd66a'; x.fillRect(4, 4, 88 * k / 20, 12);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({map:tx, depthTest:false, transparent:true});
  })(), s = new THREE.Sprite(m); s.scale.set(.66, .1375, 1); s.position.y = top + .2; s.renderOrder = 5; s.raycast = () => {}; return s;
}
function peek(from, to){   // point at a move in the list, and see it on the board
  tiles.clear(); if (from === undefined) return layTiles(); if (mode !== 'board') return; lay(tiles, TILE, from, 0x5aa9e6, .45); lay(tiles, TILE, to, 0x5aa9e6, .75); redraw();
}
function layTiles(){   // the last move, and a king in trouble
  tiles.clear();
  if (lastMv && cfg.lastmv) for (const i of [lastMv.from, lastMv.to]) lay(tiles, TILE, i, 0xe9b44c, i === lastMv.to ? .5 : .3);
  if (!over) for (const c of ['w', 'b']){ const k = kingSq(S.b, c); if (k >= 0 && att(S.b, k, c === 'w' ? 'b' : 'w')) lay(tiles, TILE, k, 0xe5483b, .6, .105); }
  redraw();
}
const FULL = {p:8, n:2, b:2, r:2, q:1, k:1};
function trophies(){   // captured pieces stand on the table: the ones you took on your right, the ones you lost on your left
  lostG.clear(); if (bScene === plainS || !cfg.trophies) return;
  const v = HUMAN === 'w' ? 1 : -1;
  for (const c of ['w', 'b']){
    const n = {}, out = []; for (const ch of S.b) if (ch && colorOf(ch) === c) n[ch.toLowerCase()] = (n[ch.toLowerCase()] || 0) + 1;
    let grown = 0; for (const t of 'qrbn') grown += Math.max(0, (n[t] || 0) - FULL[t]);   // a promoted pawn was not captured
    for (const t of 'kqrbnp') for (let i = (n[t] || 0) + (t === 'p' ? grown : 0); i < FULL[t]; i++) out.push(t);
    out.forEach((t, i) => { const g = makePiece(c === 'w' ? t.toUpperCase() : t), q = c === HUMAN ? -v : v; g.position.set(q * (5.35 + (i >> 3) * .78), .025 - (boardM.userData.lift - .075), v * (3.4 - (i & 7) * .86)); g.rotation.y = i * 2.4; lostG.add(g); });
  }
}
function refreshStatus(){
  if (over) return;
  const k = kingSq(S.b, S.turn), chk = k >= 0 && att(S.b, k, S.turn === 'w' ? 'b' : 'w');
  if (net && net.grace) return;   // the countdown is showing
  status(S.turn === HUMAN ? (chk ? 'Your king is under attack' : 'Your move') : (net ? "Opponent's move" : 'Bot is thinking…'));
}
function select(i){
  sel = i; hints.clear(); redraw(); if (i < 0) return;
  lay(hints, TILE, i, 0xf2c14e, .62, .106);
  if (cfg.dots) for (const m of pmoves(S).filter(x => x.from === i && (!x.promo || x.promo === 'q'))) m.cap ? lay(hints, RINGG, m.to, 0xe5483b, .85, .107) : lay(hints, DOTG, m.to, 0xe39a2b, .9, .107);
}
const RINGG = new THREE.RingGeometry(.39, .48, 40), DOTG = new THREE.CircleGeometry(.15, 24);
function onSquare(i){
  if (home) return;
  if (busy || over || (net && net.duel) || S.turn !== HUMAN || (net && net.grace)) return;
  if (sel >= 0){ const ms = pmoves(S).filter(x => x.from === sel && x.to === i), s = S; if (ms.length > 1) return askPromo(ms, m => { if (S === s && !busy && !over && mode === 'board' && !(net && net.grace)) mine(m); }); if (ms.length) return mine(ms[0]); }
  const ch = S.b[i];
  select(ch && colorOf(ch) === HUMAN ? i : -1); if (NO_MOUSE){ const t = sel < 0 ? '' : tapText(pmoves(S).filter(x => x.from === sel && x.cap && (!x.promo || x.promo === 'q')), sel); t ? status(t) : refreshStatus(); }   // nothing to point with, so the odds show up as soon as you pick a piece
}
function mine(m){   // you have decided
  pressClock(HUMAN); if (net) net.send({t:'move', m:{from:m.from, to:m.to, promo:m.promo}, k:myTime()}); play(m);
}
function play(m){
  select(-1); busy = true; closePromo(); peek();
  if (m.cap) startDuel(m); else { wrote(S, m); S = makeMove(S, m); ply++; noteSeen(S); sync(m); next(); }
}
function next(){
  busy = false; paintGame();
  const hasK = S.b.includes('K'), hask = S.b.includes('k');
  if (!hasK || !hask){
    const won = HUMAN === 'w' ? !hask : !hasK; if (!MOD.game || net) window.blResult?.('FPS chess', won ? 1 : 0, net ? 1500 : easiest);
    status(won ? 'You captured the king' : 'Your king was captured');
    return gameOver(won ? 1 : 0, won ? 'You win' : 'You lose', won ? 'The enemy king fell in a duel.' : 'Your king fell in a duel.');
  }
  if (!pmoves(S).length){ status('Draw'); return gameOver(.5, 'Draw', 'Nobody can move.'); }
  refreshStatus(); saveNet(); saveBot();
  if (!net && S.turn !== HUMAN){ botSoon(); } else if (net) setTimeout(drain, 0);
}
let botT = 0, botN = 0;   // botN: goes up when the bot has to start over, so an answer that comes too late counts for nothing
function botSoon(){ busy = true; botN++; clearTimeout(botT); botT = setTimeout(botMove, 450); }
function botMove(){
  if (over || net || mode !== 'board' || home || S.turn === HUMAN) return;   // practice and the main screen ask again when they end
  const s = S, n = botN; botThinks().then(q => {
    if (S !== s || n !== botN || over || net || mode !== 'board' || home || S.turn === HUMAN) return;
    const ms = pmoves(S), m = q && ms.find(x => x.from === q.from && x.to === q.to && (x.promo || '') === q.promo) || ms[Math.floor(Math.random() * ms.length)]; if (!m) return next(); pressClock(S.turn); play(m);
  });
}
// the game is decided: show it, and online report it for the rating
function flagFall(c){   // the clock of c is at zero
  if (over) return; const won = c !== HUMAN; if (net) net.send({t:'flag'}); else if (!MOD.game) window.blResult?.('FPS chess', won ? 1 : 0, easiest);
  if (mode !== 'board') abortDuel(); select(-1); status(won ? 'The bot ran out of time' : 'You ran out of time'); gameOver(won ? 1 : 0, won ? 'You win' : 'You lose', won ? 'The bot ran out of time. All that computing power.' : 'Your time ran out. Nobody even had to shoot you.');
}
function gameOver(score, title, text){
  over = true; busy = false; rateText = ''; closePromo(); paintGame(); text += lastWords(); if (!net) lsWrite(BOTSAVE, null);
  if (ply >= 10) window.StreakCore?.hit();   // keeps the daily streak going. Shorter here than on the flat board: duels end games fast
  const show = () => showOv(title, text + (rateText ? '\n' + rateText : '') + (net && !net.c ? '\nYour opponent is gone.' : net && net.oppWants ? '\nYour opponent wants a rematch.' : ''), net && net.c ? 'Rematch' : 'New game', newGame, {text:'Main screen', fn:net ? leaveGame : openHome});
  if (net){ net.showEnd = show; report(score); setTimeout(drain, 0); }
  show(); paintBar();
}
function newGame(remote){
  if (net && net.duel) return leaveFriend();
  if (mode !== 'board') return;
  if (net && remote !== true){
    if (!over) return resign();
    if (!net.c) return leaveGame();
    net.iWant = true; net.send({t:'new', n:net.n + 1});
    if (!net.oppWants) return showOv('Rematch', 'Waiting for your opponent to accept.', 'Leave online game', leaveGame);
  }
  if (net){ net.n++; net.gid = net.base ? net.base + '.' + net.n : ''; net.iWant = net.oppWants = net.reported = false; setTimeout(beat, 300); }
  const swap = net && G.r.n && net.v >= 14;   // a rematch online: you both change sides
  if (net){ if (swap) HUMAN = HUMAN === 'w' ? 'b' : 'w'; freshGame(net.v >= 14 ? net.rules : null); } else { lsWrite(BOTSAVE, null); HUMAN = mySide(); freshGame(myRules()); }
  if (!net || swap) orb.yaw = HUMAN === 'w' ? 0 : Math.PI; MOD.game = false;
  hideOv(); S = initial(); ply = 0; over = false; busy = false; easiest = BOTS[cfg.bot].elo; select(-1); sync(); refreshStatus(); paintBar(); paintGame(); if (!net && !home && HUMAN === 'b') botSoon();
}
$('newBtn').onclick = () => newGame();
const paintBar = () => { $('modesBtn').hidden = !!net; $('barNet').hidden = !net; $('newBtn').textContent = !net ? 'New game' : net.duel ? net.duel.rk ? 'Leave match' : 'Leave duel' : !over ? 'Resign' : net.c ? 'Rematch' : 'New game'; };
function resign(){
  if (!net || over || mode !== 'board' || !confirm('Resign this game?')) return;
  net.send({t:'resign'}); status('You resigned'); gameOver(0, 'You lose', 'You resigned.');
}

/* ---------- board input ---------- */
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let drag = null;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => { if (mode === 'board') drag = {x:e.clientX, y:e.clientY, moved:false, btn:e.button}; });
let point = null;   // where the mouse is, looked at once per frame
canvas.addEventListener('pointerleave', () => { point = null; hover(-1); });
addEventListener('pointermove', e => {
  if (mode === 'board' && !drag && e.target === canvas && e.pointerType === 'mouse') point = {x:e.clientX, y:e.clientY};
  if (!drag || mode !== 'board') return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 5) drag.moved = true;
  if (drag.moved){ orb.yaw -= dx * .006; orb.pitch = clamp(orb.pitch + dy * .005, ...SET_LIM.tilt); drag.x = e.clientX; drag.y = e.clientY; point = null; }
});
addEventListener('pointerup', e => {
  if (!drag) return; const d = drag; drag = null;
  if (d.moved && mode === 'board') keepView();
  if (d.moved || d.btn !== 0 || mode !== 'board') return;
  const i = squareAt(e.clientX, e.clientY); if (i >= 0) onSquare(i);
});
const floorP = new THREE.Plane(V3(0, 1, 0), -.1), atP = V3();
function squareAt(x, y){   // the square under a point on the screen: the piece there, or the board itself
  ptr.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); cam.updateMatrixWorld(); ray.setFromCamera(ptr, cam);
  const h = ray.intersectObjects(piecesG.children, true)[0], p = ray.ray.intersectPlane(floorP, atP);
  if (h && (!p || h.distance <= p.distanceTo(ray.ray.origin) + .01)){ let o = h.object; while (o && o.userData.sq === undefined) o = o.parent; return o ? o.userData.sq : -1; }
  return p && Math.abs(p.x) < 4 && Math.abs(p.z) < 4 ? Math.floor(p.z + 4) * 8 + Math.floor(p.x + 4) : -1;
}
let hovered = -1, told = -1, telling = false;
function tellAbout(i){   // what the line at the top says about the square under the mouse: your chances, or how hurt that piece is
  const quiet = i < 0 || busy || over || home || S.turn !== HUMAN || (net && net.grace); const m = !quiet && sel >= 0 && pmoves(S).find(x => x.from === sel && x.to === i && x.cap), t = quiet ? '' : m ? chanceText(m) : S.b[i] ? woundText(i) : '';
  if (t){ status(t); telling = true; } else if (telling){ telling = false; refreshStatus(); }
}
function hover(i){   // a frame around a square you can do something with
  if (i !== told){ told = i; tellAbout(i); }
  if (i >= 0){ const ch = S.b[i], can = !busy && !over && S.turn === HUMAN && ((ch && colorOf(ch) === HUMAN) || (sel >= 0 && pmoves(S).some(m => m.from === sel && m.to === i))); if (!can) i = -1; }
  if (i === hovered) return; hovered = i; hoverM.visible = i >= 0; if (i >= 0){ hoverM.position.copy(sqPos(i)); hoverM.position.y = .108; } canvas.style.cursor = i >= 0 ? 'pointer' : ''; redraw();
}
canvas.addEventListener('wheel', e => { if (mode === 'board'){ orb.dist = clamp(orb.dist + e.deltaY * .01, ...SET_LIM.zoom); keepView(); e.preventDefault(); } }, {passive:false});

/* ---------- sound: see sound.js ---------- */
const sfx = makeSound(() => inside || (A && A.dark) ? HUSH : cfg), HUSH = {muted:true}, music = makeMusic(() => cfg, () => home), earV = V3();
function ear(p){   // how far away a sound is, and on which side
  earV.set(p.x - cam.position.x, 0, p.z - cam.position.z); const d = earV.length() + (camLive() ? 0 : 70); return {d, pan:d < .5 ? 0 : clamp((earV.x * Math.cos(cam.rotation.y) - earV.z * Math.sin(cam.rotation.y)) / d * .8, -.8, .8)};
}
$('muteBtn').onclick = $('ovMute').onclick = () => setCfg({muted:!cfg.muted}); const announcer = makeAnnouncer(() => cfg);
const heat = () => { if (!player || !duel) return 0; if (duel.mode) return duel.mode.heat ? duel.mode.heat() : 0; return heatOf({hp:player.hp / player.max, foe:bot && bot.hp / bot.max, left:duel.t}); };   // how exciting it is, for the music
makeAmbience(() => cfg, () => A && duel && !home && !inside && (mode === 'duel' || mode === 'wait' || (mode === 'result' && !duel.fin)) ? {theme:A.theme, on:!duel.over && (!paused || goesOn()), heat:duel.range ? null : heat} : null);

/* ---------- duel: loadouts, see arms.js ---------- */
const howTo = () => { const k = cfg.keys, m = [k.f, k.l, k.b, k.r].map(keyName); return (m.every(x => x.length === 1) ? m.join('') : m.join(', ')) + ' move, mouse aim, ' + (player && player.st.none ? '' : 'click fire, ') + keyName(k.ab) + ' ability, ' + (player && player.st.none ? '' : keyName(k.rl) + ' reload, ') + (player && player.st.scope ? (cfg.rclick === 'scope' ? 'right click' : keyName(k.scope)) + ' scope, ' : '') + keyName(k.jump) + ' jump.' + kitHow(player); };
const ABN = {stomp:'Stomp', sprint:'Sprint', leap:'Leap', dash:'Dash', wall:'Wall', blink:'Blink', shield:'Shield', scream:'Scream', step:'Step', decree:'Decree'};

/* ---------- duel: arena ---------- */
function seeded(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const EXTRA = {station:'Space station', ...Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [k, t.name]))};   // every arena, by key
function makeArena(rnd, range, theme, bare){   // bare: without anything to jump on, for an opponent whose version doesn't have it
  const a = makeRoom(rnd, range, theme), nav = makeNav(a); return equip(a, bare ? {} : a.big ? a.big.gear : null, (x, z) => nav.free(x, z, 1.15));
}
function makeRoom(rnd = Math.random, range = false, theme = 'station'){
  const sc = new THREE.Scene(), boxes = [];
  const addBox = (bx, bz, hx, hz, h, col, kind) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, h, hz * 2), boxMat[col] = boxMat[col] || new THREE.MeshStandardMaterial({color:col, roughness:.7}));
    m.position.set(bx, h / 2, bz); sc.add(m);
    const b = {x:bx, z:bz, hx, hz, h, mesh:m, box:new THREE.Box3(V3(bx - hx, 0, bz - hz), V3(bx + hx, h, bz + hz))}; boxes.push(b); if (kind) skin(b, kind); return b;
  };
  if (THEMES[theme]){ const t = buildTheme(theme, sc, rnd, addBox, PGEO, range); return {sc, boxes, addBox, name:t.name, quiet:!!t.quiet, theme, half:12}; }
  if (Object.hasOwn(BIGS, theme)){ const t = buildTheme(theme, sc, rnd, addBox, {...PGEO, low:GEO}, false, BIGS[theme]); return {sc, boxes, addBox, name:t.name, theme, half:t.half, big:t}; }
  const run = theme.startsWith('run:') && courseOf(theme, seeded); if (run){ buildTheme('run-' + run.look, sc, rnd, addBox, {...PGEO, low:GEO}, false, run); return {sc, boxes, addBox, name:run.name, theme, half:run.half, big:run, lone:true}; }
  sc.background = new THREE.Color(0x0f1318); sc.fog = new THREE.Fog(0x0f1318, 16, 46); sc.add(spaceSky());
  sc.add(new THREE.HemisphereLight(0xfff1d6, 0x202830, 2.4));
  const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(5, 12, 3); sc.add(d);
  const E = MODELS.env, still = new THREE.Group();   // still: everything that never moves, joined at the end
  if (E.plate && E.wall){   // sci-fi arena from the model kit: checkered metal floor, wall panels, props, coloured lights
    for (const [lx, lz, c] of [[-8, -8, 0xffb25a], [8, 8, 0xffb25a], [-8, 8, 0x7fb8ff], [8, -8, 0x7fb8ff]]){ const l = new THREE.PointLight(c, 18, 20); l.position.set(lx, 4, lz); sc.add(l); }
    if (!stationShell || stationShell.userData.n !== Object.keys(E).length){
      const g = new THREE.Group();
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++){ const q = ((i + j) % 2 && E.plate2 ? E.plate2 : E.plate).clone(); q.position.set(-10 + i * 4, -.01, -10 + j * 4); g.add(q); }
      for (let i = 0; i < 6; i++) for (const [wx, wz, ry] of [[-10 + i * 4, -12.6, Math.PI / 2], [-10 + i * 4, 12.6, -Math.PI / 2], [-12.6, -10 + i * 4, Math.PI], [12.6, -10 + i * 4, 0]]){ const w = E.wall.clone(); w.position.set(wx, 0, wz); w.rotation.y = ry; g.add(w); }
      for (const [k, px, pz] of [['barrel', -11, -11], ['barrel', 11, -11], ['barrel', -11, 11], ['barrel', 11, 11], ['barrel', -10.2, -11.2], ['barrel', 10.2, 11.2], ['computer', -4, -11.4], ['computer', 4, 11.4]]) if (E[k]){ const o = E[k].clone(); o.position.set(px, 0, pz); g.add(o); }
      stationShell = bake(g); stationShell.userData = {n:Object.keys(E).length, keep:true};
    }
    sc.add(stationShell);
  } else {   // the model files did not load
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const x = cv.getContext('2d'); x.fillStyle = '#caa97a'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#6f4a33'; x.fillRect(0, 0, 32, 32); x.fillRect(32, 32, 32, 32);
    const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(12, 12); tx.magFilter = THREE.NearestFilter; tx.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({map:tx, roughness:.8})); floor.rotation.x = -Math.PI / 2; sc.add(floor);
    const wm = new THREE.MeshStandardMaterial({color:0x2c333c, roughness:.9});
    for (const [px, pz, w, dd] of [[0,-12.25,24.5,.5],[0,12.25,24.5,.5],[-12.25,0,.5,24.5],[12.25,0,.5,24.5]]){
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(w, 4, dd), wm); w1.position.set(px, 2, pz); sc.add(w1);
    }
  }
  function skin(b, kind){   // dress a collision box with model pieces (crate stack, column or wall panels)
    const g = new THREE.Group();
    if (kind === 'crate' && E.crate){
      const sz = E.crate.userData.size, nx = Math.max(1, Math.round(b.hx * 2 / 1.1)), nz = Math.max(1, Math.round(b.hz * 2 / 1.1)), ny = Math.max(1, Math.round(b.h / 1.1)), cw = b.hx * 2 / nx, cd = b.hz * 2 / nz, ch = b.h / ny;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (let k = 0; k < ny; k++){ const c = E.crate.clone(); c.scale.set(cw / sz.x, ch / sz.y, cd / sz.z); c.position.set(b.x - b.hx + cw * (i + .5), ch * k, b.z - b.hz + cd * (j + .5)); g.add(c); }
    } else if (kind === 'column' && E.column){
      const sz = E.column.userData.size, c = E.column.clone(); c.scale.set(b.hx * 2 / sz.x, b.h / sz.y, b.hz * 2 / sz.z); c.position.set(b.x, 0, b.z); g.add(c);
    } else if (kind === 'wall' && E.wall){
      const sz = E.wall.userData.size, ax = b.hx >= b.hz, len = (ax ? b.hx : b.hz) * 2, th = (ax ? b.hz : b.hx) * 2, n = Math.max(1, Math.round(len / 4)), tl = len / n;
      for (let i = 0; i < n; i++){ const w = E.wall.clone(); w.scale.set(th / sz.x, b.h / sz.y, tl / sz.z);
        if (ax){ w.rotation.y = Math.PI / 2; w.position.set(b.x - b.hx + tl * (i + .5), 0, b.z); } else w.position.set(b.x, 0, b.z - b.hz + tl * (i + .5)); g.add(w); }
    } else return;
    still.add(g); b.mesh.visible = false;
  }
  if (range){ addBox(-7, 3, 1.1, 1.1, 1.1, 0x8a6a4a, 'crate'); addBox(7, 3, 1.1, 1.1, 2.2, 0x8a6a4a, 'crate'); sc.add(bake(still)); return {sc, boxes, addBox, name:'Practice', theme, half:12}; }
  const name = ['Scatter', 'Pillars', 'Broken wall', 'Cross'][Math.floor(rnd() * 4)], cr = 0x8a6a4a, sn = 0x6a717c;
  if (name === 'Pillars') for (const px of [-6, -2, 2, 6]) for (const pz of [-3.5, 3.5]) addBox(px, pz, .45, .45, 3, sn, 'column');
  else if (name === 'Broken wall'){ addBox(-5.5, 0, 3, .5, 2.4, sn, 'wall'); addBox(5.5, 0, 3, .5, 2.4, sn, 'wall'); addBox(0, -3.5, 1, 1, 1.6, cr, 'crate'); addBox(0, 3.5, 1, 1, 1.6, cr, 'crate'); }
  else if (name === 'Cross'){ addBox(0, 0, 3.5, .5, 2, sn, 'wall'); addBox(0, 0, .5, 3.5, 2, sn, 'wall'); }
  else for (let i = 0; i < 8; i++) addBox((rnd() * 2 - 1) * 9, (rnd() * 2 - 1) * 5.5, .8 + rnd() * .8, .8 + rnd() * .8, 1.4 + rnd(), 0x8a6a4a, 'crate');
  sc.add(bake(still));
  return {sc, boxes, addBox, name:'Space station', theme, half:12};
}
const boxMat = {}; let stationShell = null;
function dropArena(){   // the duel is over: give back the memory of everything made for it
  if (!A) return; const keep = new Set([SPG, SHG, BUBG, MFG, FLG, ...Object.values(PGEO), ...Object.values(GEO)]);
  debris.clear(); if (player && player.mesh) A.sc.remove(player.mesh);
  for (const o of [...A.sc.children]) if (o.userData.keep) A.sc.remove(o);
  A.sc.traverse(o => { if (o.geometry && !keep.has(o.geometry) && !o.geometry.userData.keep && !o.userData.gun) o.geometry.dispose(); });
  A = null; resize();
}
const pickTheme = () => { if (cfg.arena !== 'any') return cfg.arena; const k = Object.keys(EXTRA).filter(x => x !== lastTheme); return k[Math.floor(Math.random() * k.length)]; };   // never the same one twice in a row
let lastTheme = '';

/* ---------- duel: fighters ---------- */
let duel = null, player = null, bot = null, T = 0, firing = false, wantAb = false, kick = 0, hurtT = 0, hitT = 0, paused = false, gunMesh = null;
const tracers = [], sparks = [], K = {}, debris = makeDebris(), climb = {p:0, y:0}, swing = {x:0, y:0, bob:0, drop:0, air:false}, shook = {v:0};   // climb: how far shooting pushed the aim. swing: how the gun lags behind your hands
const SPG = new THREE.SphereGeometry(.035, 4, 4), SPM = {}, TRM = {}, SHG = new THREE.CylinderGeometry(.011, .011, .035, 6), SHM = new THREE.MeshStandardMaterial({color:0xe0b04a, metalness:.6, roughness:.35});
const BUBG = new THREE.SphereGeometry(1.1, 16, 12), BUBM = new THREE.MeshBasicMaterial({color:0x8fd0ff, transparent:true, opacity:.22, depthWrite:false}), MFG = new THREE.PlaneGeometry(.55, .55);
const MFM = (() => {   // the flash at the end of a gun: a ragged star
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, '#fff'); g.addColorStop(.25, '#ffe9a8'); g.addColorStop(.55, '#ff9c3a88'); g.addColorStop(1, '#ff7a1a00');
  x.fillStyle = g; x.beginPath(); for (let i = 0; i < 18; i++){ const a = i / 18 * 6.283, r = i % 2 ? 11 : 24 + (i * 7) % 8; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({map:t, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide});
})();
let flash = null; const FLG = new THREE.PlaneGeometry(.26, .26), FLM = MFM.clone(); FLM.depthTest = false;
function dress(f, paint){   // the piece as others see it, gun in hand
  const g = new THREE.Group(), pc = makePiece(f.ch), hh = f.h;
  if (f.mat) pc.traverse(o => { if (o.isMesh) o.material = f.mat; });
  pc.scale.setScalar(hh / PH[f.t]); g.rotation.order = 'YXZ'; g.add(pc); A.sc.add(g); f.mesh = g; f.body = pc;
  f.mf = new THREE.Mesh(MFG, MFM); f.mf.position.set(.32, hh * .5, -.25 - f.st.g[2]); f.mf.visible = false; f.mfT = 0; g.add(f.mf);
  if (paint !== 'none') arm(f, paint);
}
const ownLook = f => { const o = makePiece(f.ch); if (f.mat) o.traverse(q => { if (q.isMesh) q.material = f.mat; }); wear(o, f.t, skinOf(f), plainOf(f)); return o; };
function arm(f, paint){   // put a gun in its hand, or repaint the one it has
  if (f.gun){ f.mesh.remove(f.gun); inkOff(f.gun); } f.paint = paint; f.mf.material = flashMat(shotsOf(f)) || MFM; f.mf.position.z = -.25 - f.st.g[2];
  f.gun = gunModel(f.t, paint, f.st); f.gun.traverse(o => { o.userData.gun = true; }); f.gun.position.set(.32, f.h * .5, -.25 - f.st.g[2] / 2); f.mesh.add(f.gun); dressSkin(f); redraw();
}
const inkOff = g => g.traverse(o => { if (o.userData.st) for (const m of [o.material].flat()) m.dispose(); });   // a gun with a sticker has materials of its own
function mkFighter(ch, isPlayer, x, z, yaw, paint, o){   // o: anything that is different about this one, such as mat: its own color, g: which of its guns, st: its own numbers, lv: how good it is
  const t = ch.toLowerCase(), g = o && o.g !== undefined ? gunNo(t, o.g) : isPlayer ? myGun(t) : 0, st = o && o.st || arms(duel && duel.w, t, g);
  const f = {ch, t, st, isPlayer, low:0, pos:V3(x, 0, z), vy:0, imp:V3(), yaw, pitch:0, hp:st.hp, max:st.hp, cd:0, abT:0, tossT:0, sprintT:0, shieldT:0, ammo:st.mag, rl:0, spin:0, trigT:-9, boltT:0, h:DUEL_H[t], mesh:null, ai:{t:0, s:1, seen:0}, ...o, g};
  if (!isPlayer) dress(f, paint);
  f.bub = new THREE.Mesh(BUBG, BUBM);
  f.bub.visible = false; A.sc.add(f.bub);
  return f;
}
const lvOf = f => f.lv || foe();
const newRules = () => !net || net.v >= 8;   // the other guns and the jump pads: both players need them
const gunOf = t => gunNo(t, +cfg.guns[ORDER.indexOf(t)]), myGun = t => newRules() ? gunOf(t) : 0, anyGun = t => Math.floor(Math.random() * ARMS[t].length);
const pickGun = (t, g) => setCfg({guns:[...cfg.guns].map((v, i) => ORDER[i] === t ? g : v).join('')});
function regun(f, g){   // another gun for somebody who is already standing there
  f.g = gunNo(f.t, g); f.st = arms(duel.w, f.t, f.g); f.ammo = f.st.mag; f.rl = f.spin = f.boltT = 0; f.cd = 0;
  if (f.isPlayer){ cam.remove(gunMesh); mountGun(); ammoWas = null; } else if (f.mesh) arm(f, net ? net.rig || 'factory' : 'factory');
}
function mkGun(f){   // the model of the gun it holds now, see swap.js
  if (f.isPlayer){ cam.remove(gunMesh); mountGun(); kick = 0; ammoWas = null; gunMesh.visible = !f.man; $('abN').textContent = ABN[f.st.ab] + abKeys(); if (duel.range) paintRange(); } else if (f.mesh) arm(f, f.paint || 'factory');
}
function reload(f){
  if (f.rl > 0 || f.ammo >= f.st.mag || duel.over) return; f.rl = f.st.rl; f.rlAt = 0; if (f.isPlayer) sfx.empty();
}
function reloading(f, dt){
  if (f.rl > 0){
    f.rl -= dt; const q = 1 - f.rl / f.st.rl;
    if (f.isPlayer) while (f.rlAt < 3 && q >= [.12, .58, .86][f.rlAt]) sfx.reload(f.t, f.rlAt++);
    if (f.rl <= 0){ f.rl = 0; f.ammo = f.st.mag; }
  }
  if (f.st.spin){ const on = T - f.trigT < .12, was = f.spin; f.spin = clamp(f.spin + (on ? dt / f.st.spin : -dt / .5), 0, 1); if (f.isPlayer && f.spin > 0 && (f.whT = (f.whT || 0) - dt) <= 0 && (on || was < 1)){ f.whT = .06; sfx.whirr(f.spin); } }
  if (f.boltT > 0 && (f.boltT -= dt) <= 0 && f.isPlayer) sfx.bolt(f.st.bolt);
}
function breakUp(f, soft, by){   // the piece falls apart, or whatever the gun of by makes of it. soft: slower, for the killcam
  if (A.dark){ if (f.mesh) f.mesh.visible = false; f.bub.visible = false; return; }   // in a copy of the arena nobody here is looking at, see cup.js
  if (popInto(popOf(by), f, soft)){ if (f.mesh) f.mesh.visible = false; f.bub.visible = false; sfx.shatter(f.isPlayer && !kc ? null : ear(f.pos)); return; }
  const geo = PGEO[f.t] || GEO[f.t], big = f.size || 1, k = big * f.h / (PGEO[f.t] ? PH[f.t] : geo.boundingBox ? geo.boundingBox.max.y : PH[f.t]), m = bitsOf(f), c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  let list = chunks(geo); if (duel.mode && (slow < 1 || debris.size > 34)) list = list.filter((q, i) => i % 2 === 0);   // fewer pieces of pieces when there is a crowd
  for (const q of list){
    const o = new THREE.Mesh(q.g, m(q.c.y * k / f.h / big)), x = q.c.x * k, z = q.c.z * k; o.scale.setScalar(k); o.position.set(f.pos.x + x * c + z * s, f.pos.y + q.c.y * k, f.pos.z - x * s + z * c); o.rotation.y = f.yaw; A.sc.add(o);
    const out = V3(o.position.x - f.pos.x, 0, o.position.z - f.pos.z).multiplyScalar(5), u = soft ? 1 : 1.25;
    debris.add(o, V3((out.x + (Math.random() - .5) * 3) * u, 1 + Math.random() * 3.2 + q.c.y, (out.z + (Math.random() - .5) * 3) * u), V3((Math.random() - .5) * 13, (Math.random() - .5) * 13, (Math.random() - .5) * 13), soft ? 9 : 1.6 + Math.random() * .8, q.r * k);
  }
  if (f.mesh) f.mesh.visible = false; f.bub.visible = false; sfx.shatter(f.isPlayer && !kc ? null : ear(f.pos)); redraw();
}
function shellOut(){   // an empty shell, out to the right
  if (!cfg.shake || slow < .8 && Math.random() < .6) return; const m = new THREE.Mesh(SHG, SHM), r = V3(Math.cos(player.yaw), 0, -Math.sin(player.yaw)), big = player.st.back > 1.5; m.scale.setScalar(big ? 1.5 : 1);
  m.position.copy(cam.localToWorld(V3(.27, -.17, -.55))); m.rotation.set(1.4, player.yaw, 0); A.sc.add(m); debris.add(m, r.multiplyScalar(1.4 + Math.random()).add(V3(0, 1.8 + Math.random(), 0)), V3(Math.random() * 20, 9, Math.random() * 20), .9, .015);
}
function resolve(f){
  const r = .45;
  for (const b of duel && duel.mode && duel.mode.solid ? [...A.boxes, ...duel.mode.solid(f)] : A.boxes){
    if (f.pos.y > b.h - .1) continue;
    const cx = clamp(f.pos.x, b.x - b.hx, b.x + b.hx), cz = clamp(f.pos.z, b.z - b.hz, b.z + b.hz);
    const dx = f.pos.x - cx, dz = f.pos.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < r * r){ if (d2 > 1e-6){ const d = Math.sqrt(d2), k = (r - d) / d; f.pos.x += dx * k; f.pos.z += dz * k; } else f.pos.x += r; }
  }
  const e = (A.half || 12) - .5; f.pos.x = clamp(f.pos.x, -e, e); f.pos.z = clamp(f.pos.z, -e, e);
}
function phys(f, dt, dir, jump){
  settle(f, dt); if (jump && !f.ride && !f.man && f.slideT > 0) f.slideT = 0; const sp = f.st.sp * sprints(f) * pace(f) * (f.legs > T ? .45 : 1) * (f.scoped ? SLOW : 1); dir = bent(f, slideDir(f, dir)); if (f.stone > T) jump = false;   // legs, stone and moon: pranks, see mods.js
  if (f.ride || f.man) carried(f, dt, jump);
  else {
    f.pos.x += dir.x * sp * dt + f.imp.x * dt; f.pos.z += dir.z * sp * dt + f.imp.z * dt;
    f.imp.multiplyScalar(Math.exp(-5 * dt)); const fl = f.fl = floorAt(f);   // fl: the height of whatever is under it
    if (jump && f.pos.y <= fl + .001) f.vy = 6.2; if (f.st.climb && (jump || f.ai.up) && A.boxes.some(b => f.pos.y < b.h && Math.abs(f.pos.x - b.x) < b.hx + .6 && Math.abs(f.pos.z - b.z) < b.hz + .6)) f.vy = Math.max(f.vy, f.st.climb);
    f.vy -= (A.moon > T ? 6 : 20) * dt; f.pos.y = Math.max(fl, f.pos.y + f.vy * dt); if (f.pos.y === fl && f.vy < 0) f.vy = 0;
    padStep(f); resolve(f);
  }
  f.cd = Math.max(f.cd - dt, -.05); reloading(f, dt); f.abT -= dt; f.tossT -= dt; f.sprintT -= dt; f.shieldT -= dt;
  if (f.mesh){ f.mesh.position.copy(f.pos); f.mesh.rotation.y = f.yaw; lean(f, dt); f.mfT -= dt; if (f.mfT <= 0) f.mf.visible = false; if (f.gun){ f.gun.rotation.x += ((f.rl > 0 ? -.8 : 0) - f.gun.rotation.x) * Math.min(1, dt * 9); turnGun(f); } pose(f); }
  f.bub.visible = f.shieldT > 0 || f.safeT > 0; f.bub.position.set(f.pos.x, f.pos.y + .95, f.pos.z);
}
function turnGun(f){ const w = twirl(f); if (w || f.turned){ f.turned = !!w; f.gun.rotation.y = w ? w[1] : 0; f.gun.rotation.z = w ? w[2] : 0; } }   // it shows off its gun
function lean(f, dt){ if (!f.st.reach) return; f.lunge = Math.max(0, (f.lunge || 0) - dt); f.mesh.rotation.x = f.lunge > 0 ? -Math.sin(f.lunge / .25 * Math.PI) * .6 : -.12; f.mesh.rotation.z = Math.sin(T * 7 + (f.seat || 0)) * .09; }   // a zombie shuffles, and throws itself at you
const rayR = new THREE.Ray(), hitV = V3(), ballS = new THREE.Sphere();
const FAR = 60;   // how far a shot goes when nothing is in the way
const BALLS = f => f.balls || [[f.h * .8, .3, true], [f.h * .45, .55, false]];   // where a piece can be hit: the head and the body
function cast(o, dir, list, thru){   // everyone on this line in front of the first wall, nearest first
  rayR.origin.copy(o); rayR.direction.copy(dir); let wall = FAR; const hits = [];
  for (const b of thru ? [] : A.boxes) if (rayR.intersectBox(b.box, hitV)) wall = Math.min(wall, hitV.distanceTo(o));
  for (const f of list){
    let best = null; if (f.prop){ if (rayR.intersectBox(f.prop.box, hitV)){ const d = hitV.distanceTo(o); if (d < wall) hits.push({f, d, head:false}); } continue; }   // Hide and Seek: a hider is as big as the thing it looks like
    const low = squash(f), thin = low < 1 ? .55 + .45 * low : 1; for (const [dy, rad, head] of BALLS(f)){ ballS.center.set(f.pos.x, f.pos.y + dy * low, f.pos.z); ballS.radius = rad * thin * (head && f.ego || 1); if (rayR.intersectSphere(ballS, hitV)){ const d = hitV.distanceTo(o); if (d < wall && (!best || d < best.d)) best = {f, d, head}; } }
    if (best) hits.push(best);
  }
  if (hits.length > 1) hits.sort((a, b) => a.d - b.d); return {wall, hits};
}
const mid = f => f.prop ? f.prop.h * .5 : .9 * squash(f) * (f.st.giant ? f.size : 1), chest = f => 1.2 * squash(f) * (f.st.giant ? f.size : 1);   // where bots aim at somebody, and where they shoot from
const sees = (f, p) => { const o = V3(f.pos.x, f.pos.y + chest(f), f.pos.z); return cast(o, V3(p.pos.x, p.pos.y + mid(p), p.pos.z).sub(o).normalize(), [p]).hits.length > 0; };
const rivals = f => duel.mode ? duel.mode.rivals(f) : duel.range ? targets.filter(t => !t.down) : [f === player ? bot : player];   // who f can shoot
function tracer(a, b, col, id){   // id: somebody's own kind of shots
  if (!camLive() || A.dark) return;
  const own = shotTrail(id, a, b); if (own){ A.sc.add(own.l); tracers.push(own); return; }
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), TRM[col] = TRM[col] || new THREE.LineBasicMaterial({color:col}));
  A.sc.add(l); tracers.push({l, ttl:.07});
}
function spark(p, col){
  if (!camLive() || A.dark) return;
  SPM[col] = SPM[col] || new THREE.MeshBasicMaterial({color:col});
  for (let i = 0; i < 5; i++){ const m = new THREE.Mesh(SPG, SPM[col]); m.position.copy(p); A.sc.add(m); sparks.push({m, v:V3((Math.random() - .5) * 4, Math.random() * 3, (Math.random() - .5) * 4), ttl:.3}); }
}
function hurt(tgt, dmg, from){ if (tgt.god) return;
  if (duel.range){ tgt.hp -= dmg; hitT = .12; if (tgt.hp <= 0 && !tgt.down){ tgt.down = 1.1; duel.kills++; if (duel.drill) drillDown(tgt, duel.lastHead); breakUp(tgt, false, player); } return; }
  tgt.hp -= tgt.shieldT > 0 ? dmg * .4 : dmg;
  if (tgt.isPlayer) ouch(from, dmg); else hitT = .12;
}
function ouch(from, dmg){   // the player was hit: the edge of the screen shows where it came from
  hitBy(from, player.shieldT > 0 ? dmg * .4 : dmg); hurtT = Math.min(.25, hurtT + .08); shook.v = Math.min(1, shook.v + dmg * .03); sfx.hurt();
  if (from){ const a = Math.atan2(from.pos.x - player.pos.x, from.pos.z - player.pos.z) - player.yaw; $('from').style.transform = 'rotate(' + (Math.PI - a) + 'rad)'; fromT = .9; }
}
let fromT = 0;
function strike(f, tgt, dmg, head, how){   // f hit tgt, how: with something else than its gun. Returns the health it has left, as far as this computer knows
  if (f.fluff > T) return tgt.hp; if (f.isPlayer) duel.lastHead = head; if (duel.mode) return duel.mode.strike(f, tgt, dmg, head, how);
  if (f.isPlayer || tgt.isPlayer) { duel.by = how === 'toss' ? f.t : ''; duel.shoved = how === 'shove'; } if (net && f.isPlayer){ net.send({t:'dmg', d:dmg, w:how === 'toss' ? 2 : how === 'shove' ? 3 : 0}); owed(tgt, dmg); hitT = .12; return tgt.hp - dmg; }
  hurt(tgt, dmg, f); return tgt.hp;
}
function fire(f, tgt){   // tgt: who a bot is aiming at. The player shoots where the crosshair is
  if (duel.over || (duel.drill && drillWaits())) return; const st = f.st, mine = f.isPlayer; if (st.none){ if (mine) toss(f); return; }
  if (st.spin){ f.trigT = T; if (f.spin < 1) return; }   // it has to spin up, or charge
  if (f.cd > 0 || f.rl > 0) return; if (f.ammo <= 0) return reload(f); const look = shotsOf(f); enough(f); f.tauntT = 0; noisy(f); const far = st.reach || FAR;   // reach: claws instead of a gun, and how long the arms are
  if (st.reach) f.lunge = .25; else f.ammo--; f.cd += st.rate * (mine || net ? 1 : lvOf(f).rate); if (st.charge) f.spin = 0; sfx.shot(st.snd || f.t, mine, mine ? null : ear(f.pos)); if (st.bolt) f.boltT = st.rate * .35;
  if (!mine && !st.reach){ f.mf.visible = true; f.mf.rotation.z = Math.random() * 6; f.mfT = .06; }
  const o = V3(f.pos.x, f.pos.y + (mine ? eyeOf(f) : chest(f)), f.pos.z);
  let base, from;
  if (mine){ base = V3(0, 0, -1).applyEuler(new THREE.Euler(clamp(f.pitch + climb.p, -1.5, 1.5), f.yaw + climb.y, 0, 'YXZ')); if (duel.mode && duel.mode.aim) base = duel.mode.aim(o, base); if (MOD.own) base = MOD.own.aim(o, base) || base; cam.updateMatrixWorld(); from = cam.localToWorld(V3(.22, -.18, -.9)); }
  else { base = aimAt(f, tgt).sub(o).normalize(); from = o.clone().addScaledVector(base, .9); }
  const spr = st.spr * (f.duck && !f.slideT ? .75 : 1) + (mine ? 0 : shaky(f, lvOf(f))), all = rivals(f), ends = [], seen = [], got = new Map();
  for (let i = 0; i < st.pel; i++){
    const d = base.clone(); d.x += (Math.random() - .5) * spr * 2; d.y += (Math.random() - .5) * spr * 2; d.z += (Math.random() - .5) * spr * 2; d.normalize();
    const r = cast(o, d, all, f.thru), hits = r.hits.filter(h => h.d <= far).slice(0, 1 + (st.pierce || 0)), wall = Math.min(r.wall, far); let len = wall;
    for (const h of hits){
      const dm = st.dmg * (h.head ? st.hs || 1.5 : 1) * (net && net.v < 14 ? 1 : power(st, h.d)) * (duel.mode && duel.mode.power ? duel.mode.power(f, h.f, h.head) : 1), g = got.get(h.f) || {done:0, head:false, at:null, left:0}; got.set(h.f, g);
      g.done += h.f.shieldT > 0 || (h.f.net && h.f.net.sh) ? dm * .4 : dm; g.head = g.head || h.head; g.at = o.clone().addScaledVector(d, h.d); g.left = strike(f, h.f, dm, h.head); spark(g.at, 0xff5a4a);
      len = hits.length > (st.pierce || 0) ? h.d : wall;
    }
    const end = o.clone().addScaledVector(d, len); seen.push([end, hits.length ? 1 : r.wall < far ? 2 : 0]);
    if (!hits.length && r.wall < far) spark(end, 0xffd27a);
    if (!st.reach && (!mine || st.beam || st.rate > .2 || (f.shots = (f.shots || 0) + 1) % 3 === 0)) tracer(from, end, st.col || (mine ? 0xffd27a : 0xff8a7a), look); if (st.stick && !hits.length && r.wall < FAR) stick(end, d);
    ends.push([end.x, end.y, end.z]);
  }
  if (mine){
    for (const [who, g] of got) mark(who, g.done, g.head, g.at, g.left);
    if (got.size) duel.landed = (duel.landed || 0) + 1; duel.fired = (duel.fired || 0) + 1;
    kick = 1; climb.p = Math.min(.16, climb.p + st.up * (f.duck ? .75 : 1)); climb.y = clamp(climb.y + (Math.random() - .5) * 2 * st.side, -.06, .06); if (st.back > 1.5) shook.v = Math.max(shook.v, .25); if (!st.reach) shellOut();
    if (flash){ flash.rotation.z = Math.random() * 6; flash.scale.setScalar(.7 + Math.random() * .5 + st.back * .15); }
    if (A.quiet && ++shushN % 25 === 4) shush();
  }
  if (!duel.range && !duel.mode) rec.shot({T, mine, k:st.snd || f.t, from:from.clone(), ends:seen});
  if (duel.range){ duel.shots++; if (got.size) duel.hits++; if ([...got.values()].some(g => g.head)) duel.heads++; paintRange(); if (!duel.camp && !duel.drill) targetsHear(targets, [...got.keys()]); }
  if (net && mine) net.send({t:'shot', k:st.snd || f.t, a:[from.x, from.y, from.z], e:ends});
  if (duel.mode && duel.mode.shot) duel.mode.shot(f, from, ends);
  if (f.ammo <= 0) reload(f);
}
// who the player fights, and how well it does that: the bot from the settings, or the one picked for Just duel
const foe = () => BOTS[duel && duel.solo ? duel.lv : cfg.bot];

/* ---------- hit markers and damage numbers ---------- */
let markT = 0; const nums = [], numPool = [], numV = V3();
function mark(tgt, dmg, head, at, left){   // the player hit something
  const down = left <= 0;
  if (down) sfx.down(); else sfx.hit(head);
  if (!duel.range) duel.dealt = (duel.dealt || 0) + (net ? dmg : clamp(left + dmg, 0, dmg));   // no credit for shooting what is already dead
  if (!cfg.marks) return;
  const hm = $('hm'); markT = down ? .45 : .22; hm.setAttribute('class', down ? 'down' : head ? 'head' : '');
  // a fast gun adds to the number that is already there, instead of filling the screen
  let n = tgt.st && nums.find(x => x.tgt === tgt && x.age < .35);
  if (!n || n.shots > 11){ const el = numPool.pop() || $('nums').appendChild(document.createElement('b')); n = {el, tgt, v:0, shots:0, side:(Math.random() - .5) * .5}; nums.push(n); el.hidden = false; }
  n.v += dmg; n.shots++; n.head = n.head || head; n.age = 0; n.p = at.clone(); n.p.y = tgt.pos.y + tgt.h + .1;
  n.el.textContent = n.v < .05 ? 0 : Math.max(1, Math.round(n.v)); n.el.className = down ? 'down' : n.head ? 'head' : '';
}
function stepMarks(dt){
  markT = Math.max(0, markT - dt); const hm = $('hm'); hm.style.opacity = Math.min(1, markT * 7); hm.style.transform = 'scale(' + (1 + markT) + ')';
  for (let i = nums.length - 1; i >= 0; i--){
    const n = nums[i]; n.age += dt;
    if (n.age > .9){ dropNum(i); continue; }
    numV.set(n.p.x, n.p.y + n.age * .7, n.p.z).project(cam); const vis = numV.z < 1 && Math.abs(numV.x) < 1.1;
    n.el.style.opacity = vis ? Math.min(1, (.9 - n.age) * 3) : 0;
    if (vis) n.el.style.transform = 'translate(' + ((numV.x + 1) / 2 * innerWidth + n.side * 90).toFixed(1) + 'px,' + ((1 - numV.y) / 2 * innerHeight).toFixed(1) + 'px) translate(-50%,-100%) scale(' + (1 + Math.max(0, .12 - n.age) * 4).toFixed(2) + ')';
  }
}
function dropNum(i){ const n = nums[i]; n.el.hidden = true; numPool.push(n.el); nums.splice(i, 1); }
function clearMarks(){ markT = 0; $('hm').style.opacity = 0; while (nums.length) dropNum(0); clearTimeout(shushT); $('shush').hidden = true; }
let shushN = 0, shushT = 0;
const SHUSH = ['Shhh!', 'This is a library.', 'Some of us are reading.', 'I will call your mother.', 'That book was overdue anyway.'];
function shush(){ if (!$('say').hidden) return void shushN--; $('shush').textContent = SHUSH[Math.floor(Math.random() * SHUSH.length)]; $('shush').hidden = false; clearTimeout(shushT); shushT = setTimeout(() => { $('shush').hidden = true; }, 1600); }

function useAbility(f, dirMove){
  if (f.abT > 0 || duel.over) return; f.abT = f.st.cd; if (f.isPlayer || cam.position.distanceTo(f.pos) < 12) sfx.ab();
  const fwd = V3(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));
  switch (f.st.ab){
    case 'sprint': f.sprintT = 1.6; break;
    case 'leap': f.vy = 10.5; f.imp.addScaledVector(fwd, 9); break;
    case 'dash': spark(V3(f.pos.x, f.pos.y + 1, f.pos.z), 0x8fd0ff); f.imp.addScaledVector(dirMove && dirMove.lengthSq() > 0 ? dirMove.clone().normalize() : fwd, 20); break;
    case 'blink': spark(V3(f.pos.x, f.pos.y + 1, f.pos.z), 0x8fd0ff); f.pos.addScaledVector(fwd, 6); resolve(f); spark(V3(f.pos.x, f.pos.y + 1, f.pos.z), 0x8fd0ff); break;
    case 'shield': f.shieldT = 3; break;
    case 'stomp': if (duel.mode && duel.mode.stomp) duel.mode.stomp(f); break;
    case 'scream': if (duel.mode && duel.mode.scream) duel.mode.scream(f); break;
    case 'step': case 'decree': if (duel.mode && duel.mode.trick) duel.mode.trick(f, fwd); break;   // only on the obstacle run
    case 'wall': {
      const wide = Math.abs(fwd.x) > Math.abs(fwd.z);
      const b = A.addBox(f.pos.x + fwd.x * 2.6, f.pos.z + fwd.z * 2.6, wide ? .2 : 1.6, wide ? 1.6 : .2, 2.2, 0x5a6270); b.exp = T + 6; if (net && f.isPlayer) net.send({t:'wall', x:b.x, z:b.z, hx:b.hx, hz:b.hz}); if (duel.mode && duel.mode.wall) duel.mode.wall(f, b); break;
    }
  }
}
function playerUpdate(f, dt){ if (MOD.own) MOD.own.pre(f, dt);
  const fwd = V3(-Math.sin(f.yaw), 0, -Math.cos(f.yaw)), right = V3(Math.cos(f.yaw), 0, -Math.sin(f.yaw)), d = V3();
  const key = cfg.keys; if (!paused){ if (K[key.f]) d.add(fwd); if (K[key.b]) d.sub(fwd); if (K[key.r]) d.add(right); if (K[key.l]) d.sub(right); }
  if (d.lengthSq() > 0) d.normalize();
  if (wantAb){ wantAb = false; if (!duel.drill) useAbility(f, d); } duckNow(f, d, dt, f.pos.y <= (f.fl || 0) + .001);
  const vy = f.vy; if (!MOD.own || !MOD.own.move(f, dt, d, !paused && K[key.jump])) phys(f, dt, d, !paused && K[key.jump]);
  const ground = f.pos.y <= (f.fl || 0) + .001 && !f.ride && !f.man, walk = ground && d.lengthSq() > 0; if (ground && swing.air && vy < -3){ sfx.land(); swing.drop = Math.min(1, -vy / 12); } swing.air = !ground;
  if (walk){ const was = swing.bob; if (!(f.slideT > 0)) swing.bob += dt * f.st.sp * 1.55 * (f.sprintT > 0 ? 1.5 : 1) * (f.scoped ? SLOW : 1) * pace(f); if (Math.floor(was / Math.PI) !== Math.floor(swing.bob / Math.PI) && !f.duck){ sfx.step(f.t === 'r' || f.t === 'k' ? 1.7 : 1); noisy(f); } }
  if ((firing || f.trig) && !paused) f.man ? fireCannon(f) : fire(f);
  eyes(f, dt); tauntCam(f, dt);
}
function eyes(f, dt){   // where you look from: the kick of the gun, and the shaking
  const back = Math.exp(-(firing && f.cd > 0 ? 4 : 9) * dt); climb.p *= back; climb.y *= back;
  shook.v *= Math.exp(-7 * dt); const q = cfg.shake && !calm.matches ? shook.v * shook.v * .05 : 0;
  cam.position.set(f.pos.x, f.pos.y + eyeOf(f) - (cfg.shake ? swing.drop * .09 : 0), f.pos.z); cam.rotation.set(clamp(f.pitch + climb.p, -1.5, 1.5) + Math.sin(T * 71) * q, f.yaw + climb.y + Math.sin(T * 57) * q, Math.sin(T * 63) * q, 'YXZ');
}
function holdGun(dt, walk){   // where the gun is on your screen
  const st = player.st, s = cfg.sway && !calm.matches ? 1 : 0, g = gunMesh, q = player.rl > 0 ? 1 - player.rl / st.rl : 0, dip = q > 0 ? Math.min(1, q * 5, (1 - q) * 5) : 0, e = Math.max(dip * dip * (3 - 2 * dip), clamp(((player.upT || 0) - T) / .4, 0, 1) ** 2), k = kick * kick * (.5 + st.back * .5);
  const slack = Math.exp(-9 * dt); swing.x *= slack; swing.y *= slack; swing.drop *= Math.exp(-8 * dt); const bolt = player.boltT > 0 || (st.bolt && kick > 0 && player.cd > 0) ? Math.max(0, Math.sin(clamp((st.rate - player.cd) / st.rate * 1.6 - .5, 0, 1) * Math.PI)) : 0, b = swing.bob, hum = player.spin > 0 ? (Math.random() - .5) * .006 * player.spin : 0;
  g.position.set(.22 + swing.x * s + Math.cos(b) * .006 * s * walk + hum, -.2 + swing.y * s - Math.abs(Math.sin(b)) * .009 * s * walk - swing.drop * .05 * s - e * .24 - bolt * .03 + hum, -.45 - st.g[2] / 2 + k * .1 + e * .1);
  g.rotation.set(k * .13 + e * .28 - swing.y * 1.2 * s, swing.x * -1.6 * s, e * .35 + bolt * .28 + swing.x * -1.1 * s);
  if (player.slideT > 0 && !calm.matches){ g.rotation.z += .35 * Math.min(1, player.slideT * 4); g.position.y -= .02; } if (player.hitT > 0){ const v = Math.sin(clamp(player.hitT / .28, 0, 1) * Math.PI); g.position.x += v * .16; g.position.y -= v * .16; g.rotation.z -= v * .5; }
  const w = player.rl > 0 || player.scoped || player.dead ? enough(player) : twirl(player); if (w){ const [u, y, r] = w; g.position.lerp(V3(-.02, -.1, -.62 - st.g[2] * .35), u); g.rotation.y += calm.matches ? 1.25 * u : y; g.rotation.x += u * .16; if (!calm.matches) g.rotation.z += r; }
}
/* ---------- duel: dice ---------- */
// Aiming needs a mouse. Without one the duel is a weighted roll of the dice, and online that goes for both players.
const NO_MOUSE = !matchMedia('(any-pointer:fine)').matches && (navigator.maxTouchPoints > 0 || matchMedia('(any-pointer:coarse)').matches);
const oddsAtt = m => diceOdds(m);   // see chess-game.js, and DICE in chess-brain.js
let oppRolled = false, earlyEnd = null;
function rollDuel(){   // online the host rolls, so both screens agree
  if (!duel || duel.over || duel.range || (mode !== 'intro' && mode !== 'wait')) return;
  if (net && !net.host){ net.send({t:'roll'}); $('ovB').disabled = true; $('ovB').textContent = 'Rolling…'; return; }
  const roll = 1 + Math.floor(Math.random() * 100), aw = roll <= oddsAtt(duel.m);
  const h = duel.m && G.r.w ? diceHealth(duel.m, roll, aw) : 1; if (net) net.send({t:'end', aw, roll, h});
  endDuel(aw, roll, {h, s:0});
}
function diceText(d, roll, won){   // told from this player's side
  const mine = d.humanAtt ? oddsAtt(d.m) : 100 - oddsAtt(d.m), r = d.humanAtt ? roll : 101 - roll;
  return (NO_MOUSE ? '' : 'Your opponent has no mouse, so the dice decided. ') + 'You rolled ' + r + ' and needed ' + mine + ' or less. ' + (won ? 'You won the duel. ' : 'You lost the duel. ');
}

/* ---------- bot games are kept, so a closed tab doesn't end them ---------- */
const BOTSAVE = 'chessfile.fpsbot';
function saveBot(m, aw, res){   // m: a duel that is going on, aw: how it ended, res: see endDuel
  if (net || over || (!ply && !m)) return;
  lsWrite(BOTSAVE, {S, ply, side:HUMAN, g:pack(), easiest, odd:MOD.game, pend:m ? {from:m.from, to:m.to, promo:m.promo || '', aw, res} : null, t:Date.now()});
}
function resumeBot(sv){
  HUMAN = sv.side === 'b' ? 'b' : 'w'; orb.yaw = HUMAN === 'w' ? 0 : Math.PI; S = sv.S; ply = +sv.ply || 0; unpack(sv.g); G.r.n = 1; easiest = +sv.easiest || easiest; MOD.game = !!sv.odd; over = false; busy = false; hideOv(); select(-1); sync(); paintBar();
  const q = sv.pend, m = q && pmoves(S).find(x => x.from === q.from && x.to === q.to && (x.promo || '') === q.promo);
  if (!m) return next();
  if (typeof q.aw === 'boolean'){ applyDuel(m, q.aw, q.res); next(); } else play(m);   // a duel that was decided stays decided
}

/* ---------- duel: flow ---------- */
function mountGun(){
  if (gunMesh) inkOff(gunMesh); gunMesh = gunModel(player.t, ownRig(), player.st); gunMesh.traverse(o => { o.userData.gun = true; });
  gunMesh.position.set(.22, -.2, -.45 - player.st.g[2] / 2); flash = new THREE.Mesh(FLG, flashMat(shotsOf(player), true) || FLM); flash.renderOrder = 10; flash.visible = false; flash.position.set(0, 0, -player.st.g[2] / 2 - .03); gunMesh.add(flash); cam.add(gunMesh); A.sc.add(cam);
}
function openArena(m, set){   // m: the capture being fought over. Online its numbers decide the arena, so both players get the same one. set: seed and theme, when they were agreed on
  const seed = set ? set.seed : net ? S.full * 4099 + m.from * 64 + m.to + (S.turn === 'w' ? 1 : 2) : 0, all = Object.keys(EXTRA);
  const theme = set ? set.theme : !net ? pickTheme() : net.v >= 2 ? all[Math.floor(seeded(seed ^ 0x51f15e)() * all.length)] : 'station';   // an opponent on an older version only knows the station
  if (cam.view) cam.clearViewOffset(); hover(-1); sfx.cap(); A = makeArena(net || set ? seeded(seed) : Math.random, false, theme, !newRules()); noteWalls(A); lastTheme = theme; resize(); freshDuel();
}
function freshDuel(){ dropDemo(); freshLife(); coolAim(); $('useT').textContent = hintWas = ''; debris.clear(); clearPops(); climb.p = climb.y = shook.v = swing.x = swing.y = swing.drop = fromT = 0; swing.air = false; $('from').style.opacity = 0; paused = false; firing = false; wantAb = false; T = 0; tracers.length = 0; sparks.length = 0; hurtT = hitT = kick = 0; shushN = 0; rec.reset(); clearMarks(); dropMoves(); dropShown(); camDrop(); }
function startDuel(m){
  const humanAtt = colorOf(m.piece) === HUMAN, bc = humanAtt ? m.cap : m.piece, seed = net ? S.full * 4099 + m.from * 64 + m.to + (S.turn === 'w' ? 1 : 2) : Math.floor(Math.random() * 1e9), all = Object.keys(EXTRA);
  duel = {m, humanAtt, w:net ? netRule(ruleKey(m)) : deal(cfg.rule), t:75, over:false, sd:seed, look:net ? null : botPaint(), skin:net ? null : botSkin(), bg:net ? 0 : anyGun(bc.toLowerCase()), who:net ? null : persona()};   // w: which weapons, see rules.js. who: which bot. look, bg: the paint and the gun of the bot
  const said = net && net.where && net.where.k === ruleKey(m) && Object.hasOwn(EXTRA, net.where.a) ? net.where.a : '';   // whoever attacks may have picked the arena already
  mode = 'intro'; stage(said || (net ? net.v >= 2 ? all[Math.floor(seeded(seed ^ 0x51f15e)() * all.length)] : 'station' : humanAtt || !G.r.n ? pickTheme() : botArena(m)));   // an opponent on an older version only knows the station
  if (net){ net.pend = {from:m.from, to:m.to, promo:m.promo || '', a:said}; saveNet(); }
  status(NAMES[m.piece.toLowerCase()] + ' takes ' + NAMES[m.cap.toLowerCase()]);
  if (NO_MOUSE) showOv(NAMES[m.piece.toLowerCase()] + ' takes ' + NAMES[m.cap.toLowerCase()],
    (humanAtt ? 'You are attacking with the ' : 'You are defending with the ') + NAMES[player.t].toLowerCase() + '. Aiming needs a mouse, so here the dice do the shooting.\nYour odds: ' + (humanAtt ? oddsAtt(m) : 100 - oddsAtt(m)) + '%. Win and the piece lives. Lose and it is gone.', 'Roll the dice', rollDuel);
  else showOv(NAMES[m.piece.toLowerCase()] + ' takes ' + NAMES[m.cap.toLowerCase()],
    introText(), 'Fight', beginDuel);
  introGuns();
  $('hint').hidden = true;
  if (!net) saveBot(m);
  else if (earlyEnd){ const e = earlyEnd; earlyEnd = null; endDuel(e.aw, e.roll, e); }
  else if (oppRolled && net.host) rollDuel();
  oppRolled = false;
}

function stage(theme){   // the arena, and the two of you in it. Again when the attacker picks another place
  const {m, humanAtt} = duel, pc = humanAtt ? m.piece : m.cap, bc = humanAtt ? m.cap : m.piece, pg = player && A ? player.g : undefined, was = mode; if (A) closeArena(); openArena(m, {seed:duel.sd, theme}); mode = was; duel.theme = theme;
  const pz = net && !humanAtt ? -9 : 9, pyaw = pz > 0 ? 0 : Math.PI;   // online: the attacker starts at +9, the defender at -9
  player = mkFighter(pc, true, 0, pz, pyaw, undefined, pg === undefined ? undefined : {g:pg}); bot = mkFighter(bc, false, 0, -pz, pyaw + Math.PI, net ? net.rig || 'factory' : duel.look, {g:duel.bg, skin:duel.skin, ...duel.who});
  for (const f of [player, bot]) f.hp0 = f.hp = f.max * healthAt((f === player) === humanAtt ? m.from : victimSq(m));   // hp0: what it came with. Wounds that last are the only reason for it to be less than max
  if (net) bot.net = {pos:bot.pos.clone(), yaw:bot.yaw, sh:0};
  mountGun(); cam.position.set(0, 1.6, pz); cam.rotation.set(0, pyaw, 0, 'YXZ');
  $('pName').textContent = 'You · ' + NAMES[player.t]; $('eName').textContent = (net ? net.opp || 'Opponent' : bot.nick) + ' · ' + NAMES[bot.t]; if (net) named($('eName'), net.opp); $('abN').textContent = ABN[player.st.ab] + abKeys(); redraw();
}
function moveArena(theme){   // you attack, so you pick
  if (mode !== 'intro' || !duel || !duel.m || !duel.humanAtt || theme === duel.theme) return; stage(theme); $('ovP').textContent = introText(); introGuns();
  if (net){ net.where = {k:ruleKey(duel.m), a:theme}; net.send({t:'where', ...net.where}); if (net.pend) net.pend.a = theme; saveNet(); }
}
function gotWhere(m){   // they attack, and they have picked
  if (!Object.hasOwn(EXTRA, m.a) || net.v < 14) return; net.where = {k:+m.k || 0, a:m.a}; if (!A || !duel || !duel.m || duel.friend || duel.over || duel.humanAtt || ruleKey(duel.m) !== net.where.k || (mode !== 'intro' && mode !== 'wait') || duel.theme === m.a) return;
  stage(m.a); if (net.pend) net.pend.a = m.a; saveNet(); if (mode === 'intro' && !NO_MOUSE){ $('ovP').textContent = introText(); introGuns(); }
}

/* Online the host deals the weapons for every duel and says so when it opens ('rule'), and again when they press Fight, so nobody can start without knowing. */
const deed = d => { const n = !d.dice && d.t > 0 && gunName(d.won ? player : bot, d.won ? 0 : 1); return n ? (d.won ? n + ' did that. ' : 'Deleted by ' + n + '. ') : ''; };   // their gun has a name
const died = d => d.shoved && d.t > 0 ? 'Shoved off the board. ' : !d.by ? deed(d) : d.t > 0 ? TOSS[d.by].die + '. ' + (!net && !d.won ? '\u201c' + gloat(d.by, Math.floor(T * 60)) + '\u201d\n' : '') : '';   // d.by: the last hit was something this piece threw
const lost = d => d.won || d.dice || d.t <= 0 ? '' : howYouDied(bot, 0) + ' ';   // how many hits that took
const ruleKey = m => S.full * 4099 + m.from * 64 + m.to, ruleLine = () => ruleName(duel.w) ? ruleName(duel.w) + '. ' : '';
function netRule(k){
  if (net.v < 12) return 'own'; if (net.host){ const w = deal(cfg.rule); net.send({t:'rule', k, w}); return w; } return net.rule && net.rule.k === k ? net.rule.w : 'own';
}
const introText = () => A.name + '. ' + (duel.humanAtt ? 'You are attacking.' : G.r.n && (!net || net.v >= 14) ? 'You are defending, so ' + (net ? 'they pick the place.' : 'the bot picked the place.') : 'You are defending.') + ' Win and the piece lives. Lose and it is gone.' + hurtLine() + (ruleLine() ? '\n' + ruleLine() : '');
const hurtLine = () => { const l = [[player, 'You start'], [bot, (net ? oppName() : 'The bot') + ' starts']].filter(([f]) => f.hp0 < f.max).map(([f, x]) => x + ' with ' + Math.ceil(f.hp0) + ' of ' + Math.round(f.max) + ' health.'); return l.length ? '\n' + l.join(' ') : ''; };   // wounds from earlier
function setRule(w){   // guest: the host has dealt
  if (!duel || duel.w === w || !player || !bot) return; duel.w = w; if (NO_MOUSE) return; regun(player, player.g); regun(bot, bot.g); if (mode === 'intro'){ $('ovP').textContent = introText(); introGuns(); }
}
function introGuns(){   // the last moment to change your mind about your gun
  if (NO_MOUSE || mode !== 'intro') return; arenaRow(); duelCard(player, bot, net ? oppName() : foe().name + ' bot'); $('ovG').hidden = true; if (!newRules() || oneGun(duel.w) || duel.w === 'toss') return; const box = $('ovG'); box.hidden = false; gunRow(box, player.t, () => { regun(player, myGun(player.t)); drawKeys($('ovK'), player); redraw(); });
}

/* ---------- practice: targets that never shoot back ---------- */
let targets = [], statusWas = '';
function sideShow(){   // leaves the chess game where it is. leaveSide() goes back to it
  if (home){ toHome = true; closeHome(); }
  if (!setP.hidden) closeSet(); nv.hidden = soloP.hidden = paintP.hidden = true; hideOv(); select(-1); hover(-1); drag = null; statusWas = $('status').textContent; status('');
}
function startRange(camp, run){   // camp: with orders, see bootcamp.js. run: {t, g}, thirty seconds with that gun, see drill.js
  if (mode !== 'board' || net) return;
  if (home) played('range'); sideShow();
  A = makeArena(Math.random, true, cfg.arena === 'any' ? 'station' : cfg.arena); noteWalls(A); resize(); freshDuel(); bot = null;
  duel = {range:true, camp:camp === true, t:0, over:false, shots:0, hits:0, heads:0, kills:0};
  player = null; rangePiece(duel.camp ? 'n' : run ? run.t : 'p'); if (duel.camp || run) regun(player, run ? run.g : 0);   // always the knight, whose ability anybody can see
  targets = run ? drillStart() : [...(duel.camp ? 'pnrq' : 'pnbrqk')].map((t, i) => { const f = mkFighter(HUMAN === 'w' ? t : t.toUpperCase(), false, 0, 0, Math.PI); f.strafe = i % 2 ? 1.6 + i * .5 : 0; f.w = 1 + i * .4; return f; });   // the four of boot camp are easier: they only walk
  if (!run) targets.forEach(placeTarget);
  $('duel').classList.add('range'); $('duel').classList.toggle('camp', duel.camp); if (duel.camp) campStart(); $('duel').hidden = false; $('hint').hidden = true; mode = 'duel'; lockPointer();
}
function rangePiece(t){   // swap piece, and with it the gun, speed and ability. The piece you already are: its next gun
  if (player && player.t === t) pickGun(t, (gunOf(t) + 1) % ARMS[t].length);
  const o = player; if (o){ cam.remove(gunMesh); A.sc.remove(o.bub); if (o.mesh) A.sc.remove(o.mesh); }
  player = mkFighter(HUMAN === 'w' ? t.toUpperCase() : t, true, 0, 9, 0);
  if (o){ player.pos.copy(o.pos); player.yaw = o.yaw; player.pitch = o.pitch; }
  mountGun(); kick = 0; $('abN').textContent = ABN[player.st.ab] + abKeys(); paintRange();
}
function placeTarget(f){
  for (let i = 0; i < 30; i++){
    f.pos.set((Math.random() * 2 - 1) * 9, 0, -10 + Math.random() * 11);
    if (f.pos.distanceTo(player.pos) > 5 && targets.every(o => o === f || Math.abs(o.pos.z - f.pos.z) > 1.4 || Math.abs(o.pos.x - f.pos.x) > 3)) break;
  }
  f.hp = f.max; f.down = f.vy = 0; f.go = null; f.bub.visible = false; f.dir = Math.random() < .5 ? -1 : 1; f.mesh.rotation.z = 0; f.mesh.visible = true;
}
function rangeUpdate(dt){
  if (duel.drill) return;
  for (const f of targets){
    if (f.down){ f.down -= dt; if (f.down <= 0) placeTarget(f); }
    else if (!duel.camp) targetMoves(f, dt); else if (f.strafe){ f.pos.x += f.dir * f.strafe * dt; if (Math.abs(f.pos.x) > 9.5) f.dir = -Math.sign(f.pos.x); resolve(f); }
    f.mesh.position.copy(f.pos); f.mesh.rotation.y = Math.atan2(f.pos.x - player.pos.x, f.pos.z - player.pos.z);
  }
}
function paintRange(){
  const d = duel;
  $('rgS').textContent = NAMES[player.t] + ', ' + player.st.gun.toLowerCase() + '. Hits ' + d.hits + ' of ' + d.shots + (d.shots ? ' (' + Math.round(d.hits / d.shots * 100) + '%)' : '') + ', headshots ' + d.heads + ', knocked down ' + d.kills;
}
function leaveSide(){
  if (rankBusy()) return rankLeave();
  if (net && net.duel) return leaveFriend();
  if (duel && duel.mode) return duel.mode.leave();
  if (!duel || !(duel.range || duel.solo)) return;
  abortDuel(); status(statusWas); wake();
}

/* ---------- just duel: pick two pieces and fight, no chess and nothing at stake ---------- */
const SOLOKEY = 'chessfile.fpsduel', soloP = $('solo'); let soloW = 0, soloL = 0, soloBack = null;
let solo = null;   // your piece, the enemy's and how good it is. Read further down
function openSolo(){
  if (mode !== 'board' || net || NO_MOUSE) return;
  soloBack = soloBack || document.activeElement; paintSolo(); soloP.hidden = false; ($('soloMe').querySelector('[aria-checked=true]') || $('soloGo')).focus();
}
function closeSolo(){ if (net && net.duel) return; soloP.hidden = true; if (soloBack && soloBack.isConnected) soloBack.focus(); soloBack = null; }
function setSolo(o){ Object.assign(solo, o); lsWrite(SOLOKEY, solo); paintSolo(); }
const body = t => STATS[t].hp + ' health, ' + ABN[STATS[t].ab].toLowerCase(), loadout = (t, g = myGun(t)) => ARMS[t][g].gun + ', ' + body(t);
function paintSolo(){
  const f = net && net.duel, locked = !!(f && f.me);
  for (const e of soloP.querySelectorAll('[data-for]')) e.hidden = (e.dataset.for === 'friend') !== !!f;
  $('soloArL').hidden = $('soloWL').hidden = !!f && !net.host; $('soloW').value = solo.w; $('soloGun').hidden = !(f && !net.host) && (solo.w === 'toss' || solo.w.startsWith('one:'));
  $('soloGo').textContent = !f ? 'Fight' : locked ? 'Change my mind' : 'Ready'; $('soloNo').textContent = f ? 'Leave duel' : 'Close';
  if (f) $('soloWait').textContent = (f.opp ? oppName() + ' has picked a piece' + (locked ? '.' : ' and is waiting for you.') : locked ? 'Waiting for ' + oppName() + ' to pick.' : oppName() + ' is choosing.')
    + (net.host ? '' : ' ' + oppName() + ' picks the arena and the weapons.') + (f.w + f.l ? ' Score: you ' + f.w + ', ' + oppName() + ' ' + f.l + '.' : '');
  for (const [id, k] of [['soloMe', 'me'], ['soloFoe', 'foe']]) for (const b of $(id).children){ const on = b.dataset.t === solo[k]; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; b.disabled = locked; }
  $('soloMeT').textContent = body(solo.me); $('soloFoeT').textContent = solo.foe === '?' ? 'You find out when it shoots you.' : body(solo.foe) + '. It brings whatever gun it likes.'; gunRow($('soloGun'), solo.me, null, locked);
  $('soloLv').value = solo.lv; $('soloAr').value = cfg.arena; $('soloTally').textContent = !f && soloW + soloL ? 'So far: ' + soloW + ' won, ' + soloL + ' lost.' : '';
}
const persona = (n = WHO[Math.floor(Math.random() * WHO.length)]) => ({nick:n, habit:habit(n)});   // who a bot is, and how that one fights
function startSolo(){
  if (net && net.duel) return lockIn(net.duel.me ? null : solo.me);
  if ((mode !== 'board' && !(mode === 'result' && duel && duel.solo)) || net) return;
  const again = mode === 'result' && !duel.won && bot && bot.nick; if (mode === 'board') sideShow(); else { hideOv(); closeArena(); } played('solo');   // whoever beat you is there again
  const t = solo.foe === '?' ? 'pnbrqk'[Math.floor(Math.random() * 6)] : solo.foe, up = c => HUMAN === 'w' ? c.toUpperCase() : c, down = c => HUMAN === 'w' ? c : c.toUpperCase();
  openArena(null); duel = {solo:true, w:deal(solo.w), lv:solo.lv, humanAtt:true, t:75, over:false};
  player = mkFighter(up(solo.me), true, 0, 9, 0); bot = mkFighter(down(t), false, 0, -9, Math.PI, botPaint(), {g:anyGun(t), skin:botSkin(), ...persona(again || undefined)}); mountGun();
  $('pName').textContent = 'You · ' + NAMES[player.t]; $('eName').textContent = bot.nick + ' · ' + NAMES[t] + ', ' + bot.st.gun.toLowerCase(); $('abN').textContent = ABN[player.st.ab] + abKeys();
  status(NAMES[player.t] + ' against ' + NAMES[t].toLowerCase()); if (ruleName(duel.w)) toast(ruleName(duel.w) + '.'); $('hint').hidden = true; $('duel').hidden = false; mode = 'duel'; lockPointer();
}
function soloDone(won){
  if (won) soloW++; else soloL++;
  const d = duel, left = Math.max(0, Math.round(player.hp)), secs = Math.max(1, Math.round(T));
  showOv(won ? 'You win' : 'You lose', died(d) + lost(d).trimStart() + (won ? 'The ' + NAMES[bot.t].toLowerCase() + ' is gone, with ' + left + ' health to spare.' : d.t <= 0 ? 'Time ran out and you were worse off.' : 'The ' + NAMES[bot.t].toLowerCase() + ' had ' + Math.max(1, Math.round(bot.hp)) + ' health left.' + tipOf(bot.nick))
    + '\nIt took ' + secs + (secs === 1 ? ' second' : ' seconds') + '. You did ' + Math.round(d.dealt || 0) + ' damage.\nSo far: ' + soloW + ' won, ' + soloL + ' lost.' + (d.lv === 'keep' ? ' The bot is now ' + keeperNow() + '.' : ''), 'Again', startSolo, {text:'Change pieces', fn:() => { leaveSide(); openSolo(); }});
}

/* ---------- just duel against a friend ----------
   net.duel is set instead of a chess game: {me, opp: the picked pieces, null while choosing, w, l: the score}.
   There is no game id, so nothing here can be saved, reported or rated. Both lock in a piece, the host sends the arena ('dgo'),
   and from there it is an ordinary online duel in which the host is the attacker. The chess game on the board is left alone. */
const isPiece = v => typeof v === 'string' && v.length === 1 && 'pnbrqk'.includes(v);
const oppName = () => (net && net.opp) || 'Your friend';
function enterFriend(){
  if (mode !== 'board'){ const side = duel && (duel.range || duel.solo || duel.mode); abortDuel(); if (side) status(statusWas); }
  clearTimeout(botT); sideShow(); toHome = true; played('duel', true); busy = false; oppRolled = false; earlyEnd = null; net.duel = {me:null, opp:null, w:0, l:0};
  status('Duel against ' + (net.opp || 'a friend')); paintBar(); lobby();
}
function lobby(){   // pick a piece and lock it in
  if (A) closeArena(); duel = null; mode = 'board'; $('duel').hidden = true; $('hint').hidden = true; hideOv();
  soloP.hidden = false; paintSolo(); $('soloGo').focus();
}
function lockIn(p){
  const d = net.duel; d.me = p; net.send({t:'pick', p}); paintSolo(); friendStart();
}
function friendStart(){   // the host starts the fight once both are ready
  const d = net.duel; if (!net.host || !d.me || !d.opp) return;
  const g = {t:'dgo', seed:Math.floor(Math.random() * 1e9), theme:pickTheme(), w:net.v >= 12 ? deal(solo.w) : 'all', a:d.me, b:d.opp}; net.send(g); friendDuel(g);
}
function friendDuel(g){   // a: the host's piece, b: the guest's
  if (!isPiece(g.a) || !isPiece(g.b)) return;
  if (!setP.hidden) closeSet(); soloP.hidden = paintP.hidden = true; if (A) closeArena(); net.duel.me = net.duel.opp = null; oppReady = false;
  openArena(null, {seed:+g.seed || 0, theme:Object.hasOwn(EXTRA, g.theme) ? g.theme : 'station'}); mode = 'intro';
  duel = {friend:true, rk:!!g.rk, n:g.n, w:net.v < 11 ? 'own' : ruleOk(g.w), m:{piece:g.a.toUpperCase(), cap:g.b, even:true}, humanAtt:net.host, seed:+g.seed || 0, t:75, over:false};
  const me = net.host ? g.a : g.b, him = net.host ? g.b : g.a, z = net.host ? 9 : -9, yaw = net.host ? 0 : Math.PI, ch = (t, host) => host ? t.toUpperCase() : t;
  player = mkFighter(ch(me, net.host), true, 0, z, yaw); bot = mkFighter(ch(him, !net.host), false, 0, -z, yaw + Math.PI, net.rig || 'factory', {g:0}); bot.net = {pos:bot.pos.clone(), yaw:bot.yaw, sh:0};
  mountGun(); cam.position.set(0, 1.6, z); cam.rotation.set(0, yaw, 0, 'YXZ');
  $('pName').textContent = 'You · ' + NAMES[me]; $('eName').textContent = oppName() + ' · ' + NAMES[him]; named($('eName'), net.opp); $('abN').textContent = ABN[player.st.ab] + abKeys(); $('hint').hidden = true;
  const title = NAMES[me] + ' against ' + NAMES[him].toLowerCase(), odds = net.host ? oddsAtt(duel.m) : 100 - oddsAtt(duel.m);
  if (NO_MOUSE) showOv(title, 'Aiming needs a mouse, so here the dice do the shooting.\nYour odds: ' + odds + '%.', 'Roll the dice', rollDuel);
  else showOv(title, A.name + '.' + (g.rk ? ' Press Fight within 30 seconds, or you lose this duel.' : '') + (ruleLine() ? '\n' + ruleLine() : ''), 'Fight', beginDuel);
  introGuns();
  if (oppRolled && net.host) rollDuel(); oppRolled = false;
}
function friendDone(won, roll){
  const d = net.duel, f = duel; if (won) d.w++; else d.l++;
  d.showEnd = () => showOv(won ? 'You win' : 'You lose', (roll ? diceText(f, roll, won) : (f.t < .5 ? 'Time ran out. ' : (died(f) || (won ? oppName() + ' is down. ' : oppName() + ' got you. ')) + (won ? '' : howYouDied(bot, bot && bot.hp) + ' ')) + 'You did ' + Math.round(f.dealt || 0) + ' damage.')
    + '\nScore: you ' + d.w + ', ' + oppName() + ' ' + d.l + '.' + (d.opp ? '\n' + oppName() + ' wants to go again.' : ''), 'Rematch', () => { const p = player.t; lobby(); lockIn(p); }, {text:'Change pieces', fn:lobby});
  d.showEnd();
}
function closeFriend(){   // back to the chess game, exactly as it was
  leaveNet(); abortDuel(); soloP.hidden = paintP.hidden = true; if (over) status(statusWas); else refreshStatus(); paintBar(); wake();
}
function leaveFriend(){
  if (rankBusy()) return rankLeave();
  net.send({t:'bye'}); const p = peer; peer = null; setTimeout(() => { try { p && p.destroy(); } catch (e){} }, 400);   // let the last message out
  closeFriend();
}
function friendGone(why){
  const d = net.duel, who = oppName(); closeFriend();
  showOv(why || who + ' left', (why ? 'Both of you should reload the page, then try again.' : d.w + d.l ? 'Final score: you ' + d.w + ', ' + who + ' ' + d.l + '.' : 'Not a single shot fired. Coward.'), 'Main screen', hideOv);
}
/* ranked duels: ranked.js talks to the server, this is what it needs from here. They are duels against a friend in which duel.rk is set.
   Nothing pauses in them (goesOn), the guest does not believe everything, and leaving is up to rankLeave(). */
const goesOn = () => !!duel && (!!duel.rk || (!!duel.mode && duel.mode.live()));   // a fight that does not wait for whoever opened a menu
let rkRoom = '';
const RK = {
  say(o){ if (!ws || ws.readyState !== 1) return false; try { ws.send(JSON.stringify({t:'rk', ...o})); return true; } catch (e){ return false; } },
  enter(){ if (net || ffaBusy()) return false; if (mode !== 'board') abortDuel(); leaveNet(); clearTimeout(botT); sideShow(); toHome = true; played('rank'); busy = false; $('hint').hidden = true; $('inv').hidden = true; return true; },
  toBoard(){ abortDuel(); $('hint').hidden = true; },
  drop(){ const p = peer; net = peer = null; oppReady = false; rkRoom = ''; try { p && p.destroy(); } catch (e){} },
  link(host, room, opp){   // room is a new name every time, so nobody has to wait until the old one is free
    this.drop(); rkRoom = room; const want = p => rkRoom === room && !net && (!p || peer === p), go = c => { net = makeNet({c:null, host, code:room, opp}); net.duel = {rk:true, me:null, opp:null, w:0, l:0}; wire(c); paintBar(); };
    const start = () => { if (!want()) return; const old = peer; peer = null; try { old && old.destroy(); } catch (e){} const p = peer = host ? new Peer('fpschess-' + room) : new Peer(), again = ms => setTimeout(() => { if (want(p)) start(); }, ms);
      p.on('error', () => again(1500)); if (!host) again(8000);
      if (host) p.on('connection', c => { const on = () => { if (!want(p)) return c.close(); go(c); net.send({t:'go', gid:'', u:myName(), v:NETV, rk:1}); }; if (c.open) on(); else c.on('open', on); });
      else p.on('open', () => { if (!want(p)) return; const c = p.connect('fpschess-' + room, {reliable:true}); c.on('open', () => { if (want(p)) go(c); else c.close(); }); }); };
    start();
  },
  duel:g => friendDuel(g),
  done(){ this.drop(); abortDuel(); if (over) status(statusWas); else refreshStatus(); paintBar(); }
};
let skipMove = 0;
function lockPointer(){   // raw mouse input where the browser allows it, plain pointer lock otherwise
  fullScreen(); try { const r = canvas.requestPointerLock({unadjustedMovement:true}); if (r && r.catch) r.catch(() => { const q = canvas.requestPointerLock(); if (q && q.catch) q.catch(() => {}); }); } catch (e){ try { canvas.requestPointerLock(); } catch (e2){} }
}
function fullScreen(){   // only if you want it. There the browser lets us keep keys like Ctrl+W to ourselves
  const el = document.documentElement; if (!cfg.full || document.fullscreenElement || !el.requestFullscreen) return;
  el.requestFullscreen({navigationUI:'hide'}).then(() => { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['KeyW', 'KeyT', 'KeyN', 'Tab', 'AltLeft', 'AltRight', 'ControlLeft', 'ControlRight']).catch(() => {}); if (mode === 'duel' && !paused && !duel.over && document.pointerLockElement !== canvas) try { canvas.requestPointerLock(); } catch (e){} }, () => {});
}
function beginDuel(){
  hideOv(); $('duel').hidden = false; paused = false;
  lockPointer();
  if (!net){ mode = 'duel'; return; }
  if (duel.rk) rankReady(); mode = 'wait'; net.send({t:'ready', p:myLook(), g:player.g || 0, x:net.mine = myFinisher(), ...(net.host && {w:duel.w})}); sendPics(net.c, m => net.send(m)); tryStart(true);   // both players must press Fight
}
function tryStart(fresh){
  if (mode !== 'wait' || !oppReady) return;
  oppReady = false; mode = 'duel'; paused = false;
  if (!fresh && document.pointerLockElement !== canvas){ paused = true; showOv('Opponent ready', 'Click Start to begin.', 'Start', () => { hideOv(); paused = false; lockPointer(); }); }
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) skipMove = 3;   // the first events after locking can be huge
  if (document.pointerLockElement === canvas && mode !== 'duel' && mode !== 'wait') return document.exitPointerLock();   // granted too late, the duel is already over
  if (mode === 'duel' && !duel.over && document.pointerLockElement !== canvas && !(MOD.own && MOD.own.open)) pauseDuel();
});
function pauseDuel(){
  paused = true; firing = false; const on = () => { hideOv(); paused = false; lockPointer(); };
  if (duel.camp && !camping()){ duel.camp = false; paintRange(); return showOv('Dismissed', campEnd(), 'Keep shooting', on, {text:'Fight a bot', fn:() => { leaveSide(); openSolo(); }}); }
  if (duel.drill && !drilling()){ const e = drillEnd(); return showOv(e.title, e.text, 'Again', () => { drillAgain(); on(); }, {text:'Pick another gun', fn:() => { const k = player.t + player.g; leaveSide(); openDrill(k); }}); }
  if (duel.drill) return showOv('Paused', 'The clock is waiting. The targets went for a smoke.', 'Resume', () => { drillBack(); on(); }, {text:'Start over', fn:() => { drillAgain(); on(); }});
  showOv(duel.rk ? 'Not paused' : 'Paused', duel.rk ? 'The duel goes on without you, and you are standing still.' : duel.mode ? duel.mode.pauseText() : duel.camp ? 'The sergeant is tapping a foot it does not have.' : duel.range ? 'Nothing here shoots back. Enjoy it while it lasts.' : 'Click Resume to jump back in.', 'Resume', on,
    duel.mode ? duel.mode.pauseAlt && duel.mode.pauseAlt() : duel.range && !duel.camp ? {text:'Thirty seconds, for a score', fn:() => { const k = player.t + player.g; leaveSide(); openDrill(k); }} : !net && duel.m && {text:'New game', fn:() => { if (!confirm('Give up this game and start a new one?')) return; abortDuel(); newGame(); }});
}
function stepFx(dt){   // flying sparks, bullet trails, shells and bits of pieces
  stepPops(dt); stepCharms(dt);
  debris.step(dt, q => { if (q.r < .02) sfx.shell(); }, A.half);
  for (let i = tracers.length - 1; i >= 0; i--){ tracers[i].ttl -= dt; if (tracers[i].ttl <= 0){ A.sc.remove(tracers[i].l); tracers[i].l.geometry.dispose(); tracers.splice(i, 1); } }
  for (let i = sparks.length - 1; i >= 0; i--){ const q = sparks[i]; q.ttl -= dt; q.v.y -= 9 * dt; q.m.position.addScaledVector(q.v, dt); if (q.ttl <= 0){ A.sc.remove(q.m); sparks.splice(i, 1); } }
}
let walked = 0, ammoWas = null, magWas = 0, hintWas = '';
function duelUpdate(dt){
  let walk = 0; const px = player ? player.pos.x : 0, pz = player ? player.pos.z : 0;
  if ((!paused || goesOn()) && !duel.over && mode !== 'wait'){
    T += dt; duel.t -= dt;
    if (duel.mode) duel.mode.update(dt); else playerUpdate(player, dt);
    walk = player.pos.y < (player.fl || 0) + .01 && !player.ride && !player.man ? Math.min(1, Math.hypot(player.pos.x - px, player.pos.z - pz) / dt / 4) : 0; if (duel.mode){} else if (duel.range){ rangeUpdate(dt); if ((duel.camp && campStep(dt)) || (duel.drill && drillStep(dt))) document.pointerLockElement === canvas ? document.exitPointerLock() : pauseDuel(); }
    else if (net){
      remoteUpdate(bot, dt);
      sendT -= dt; if (sendT <= 0){ sendT = .05; net.send({t:'st', x:player.pos.x, y:player.pos.y, z:player.pos.z, yaw:player.yaw, hp:player.hp, sh:player.shieldT > 0 ? 1 : 0, rl:player.rl > 0 ? 1 : 0, sc:aiming(player) ? 1 : 0, lo:flagsOf(player)}); }
    } else botThink(bot, player, dt);
    if (!replaying()) hearAll(dt); if (!duel.range && !duel.mode) rec.add(T, player, bot);
    for (let i = A.boxes.length - 1; i >= 0; i--) if (A.boxes[i].exp && T > A.boxes[i].exp){ A.sc.remove(A.boxes[i].mesh); A.boxes.splice(i, 1); }
    if (!duel.range && !duel.mode && (player.hp <= 0 || bot.hp <= 0 || duel.t <= 0)){   // online, the host decides the result
      if (!net || net.host) endDuel(); else if (player.hp <= 0 && !duel.dead){ duel.dead = true; net.send({t:'dead'}); } else if (duel.rk && duel.t < -6) endDuel();   // the host says nothing
    }
  }
  stepMods(dt); stepTaunts(dt); stepShown(dt); stepGadgets(dt); stepThrows(dt); kitHud(); { const h = duel.over || paused ? '' : hint(); if (h !== hintWas) $('useT').textContent = hintWas = h; }
  if (!duel.range && !player.dead) glints(duel.over ? [] : rivals(player), T); stepFx(dt); stepMarks(dt); stepSigns();
  if (duel.over && !duel.dice && !kc && !duel.fin){ if (!duel.broke && bot && !duel.mode){ duel.broke = true; breakUp(duel.won ? bot : player, false, duel.won ? player : bot); } if (!duel.won){ cam.rotation.z = Math.min(1.4, cam.rotation.z + dt * 2.5); cam.position.y = Math.max(.4, cam.position.y - dt * 2); } }
  kick = Math.max(0, kick - dt * 8 / Math.max(1, player.st.back)); flash.visible = kick > .7 && !player.st.reach; walked += (walk - walked) * Math.min(1, dt * 10); hurtT = Math.max(0, hurtT - dt); hitT = Math.max(0, hitT - dt);
  holdGun(dt, walked);
  fromT = Math.max(0, fromT - dt); $('from').style.opacity = duel.over ? 0 : Math.min(1, fromT * 2); paintHud(dt);
  if (bot) $('eHp').style.width = Math.max(0, bot.hp / bot.max * 100) + '%';
  $('tm').textContent = duel.mode ? duel.mode.title() : duel.drill ? drillLeft() : duel.range ? 'Practice' : mode === 'wait' ? 'Waiting for opponent…' : Math.max(0, Math.ceil(duel.t));
}
function paintHud(dt){   // the part of the screen that is about you: also in the preview next to the settings
  { const st = player.st, k = player.rl > 0 ? -1 : player.ammo; if (k !== ammoWas || st.mag !== magWas){ ammoWas = k; magWas = st.mag; $('ammoN').textContent = k < 0 ? 'Reloading' : k; $('ammoM').textContent = k < 0 ? '' : ' / ' + st.mag; $('ammo').classList.toggle('low', k >= 0 && k <= st.mag * .25); } $('ammoR').style.width = (player.rl > 0 ? (1 - player.rl / st.rl) * 100 : player.ammo / st.mag * 100) + '%'; }
  healthHud(); $('abC').style.width = (1 - clamp(player.abT / player.st.cd, 0, 1)) * 100 + '%';
  $('hurt').style.opacity = hurtT * 1.6; drawXh(hitT > 0, aimHud(dt, kick));
}
function noted(won){ if (duel.odd) return; if (!net && (duel.solo ? duel.lv : cfg.bot) === 'keep') kept(won);   // this duel, for your record. A friend's computer reports the same duel under the same name
  const d = duel, end = d.t > .3, v = {n:1, w:won ? 1 : 0, k:won && end ? 1 : 0, d:!won && end ? 1 : 0, h:won && end && d.lastHead ? 1 : 0, s:d.fired, l:d.landed, t:75 - Math.max(0, d.t)};
  if (v.k) jobKill(d.rk ? 'rank' : d.friend ? 'duel' : d.solo ? 'solo' : 'chess', d.by ? 'toss' : '', d.lastHead);
  note(d.rk ? 'rank' : d.friend ? 'duel' : d.solo ? 'solo' : 'chess', v, {[player.t]:{n:1, w:v.w, k:v.k, d:v.d}}, d.friend && d.seed ? 'duel-' + d.seed : null, won);
}
function endDuel(aw, roll, res){   // aw: does the attacker win? (given by the host online, worked out here otherwise) roll: the dice, when they decided it. res: {h: the health the winner has left, from 0 to 1, s: seconds}, for chess
  if (duel.over) return;
  if (aw === undefined){
    const pf = player.hp / (player.hp0 || player.max), bf = bot.hp / (bot.hp0 || bot.max);   // out of time: whoever kept more of what they came with
    const pw = bot.hp <= 0 && player.hp > 0 ? true : player.hp <= 0 && bot.hp > 0 ? false : pf > bf || (pf === bf && !duel.humanAtt);
    aw = duel.humanAtt ? pw : !pw;
    if (duel.m) res = {h:clamp((duel.humanAtt === aw ? player : bot).hp / (duel.humanAtt === aw ? player : bot).max, .05, 1), s:T}; if (net && (net.host || !duel.rk)) net.send({t:'end', aw, ...res});
  }
  const d = duel; duel.over = true; duel.aw = aw; duel.res = {h:clamp(+(res && res.h) || 1, .05, 1), s:clamp(+(res && res.s) || 0, 0, 80), x:roll ? 1 : 0}; duel.fin = !roll && finale(d, aw); mode = 'result'; firing = false; if (!net && !d.solo) saveBot(d.m, aw, d.res);
  const attWins = aw, playerWins = duel.humanAtt ? aw : !aw, m = duel.m; duel.won = playerWins; duel.dice = !!roll; if (!roll && !d.by && !d.shoved && d.t > 0 && (net || (playerWins ? bot : player).hp <= 0)) counted(playerWins ? player : bot); if (!roll) noted(playerWins); if (d.rk) rankResult(playerWins);
  if (roll) setTimeout(playerWins ? sfx.win : sfx.lose, 1100); else (playerWins ? sfx.win : sfx.lose)(); if (!roll && !playerWins && player.t === 'q' && bot.t === 'p') announcer.speak('That was embarrassing', {rare:60}); else if (!roll && d.by && d.t > 0) announcer.speak(TOSS[d.by].die);
  if (document.pointerLockElement) document.exitPointerLock();
  const then = fn => { const go = () => duel === d && mode === 'result' && fn(); if (d.fin) return setTimeout(() => duel === d && mode === 'result' && finishThem(playerWins, go), 350); if (roll || !cfg.killcam || rec.size <= 4) return setTimeout(go, 1200); setTimeout(() => duel === d && mode === 'result' && startCam(playerWins, go), 400); };   // a moment to see the last hit land
  if (d.solo) return then(() => soloDone(playerWins));
  if (d.rk) return then(() => setTimeout(() => { if (duel === d) rankNext(); }));   // not in the middle of drawing: this closes the arena
  if (d.friend){ if (roll) sfx.move(); return then(() => friendDone(playerWins, roll)); }
  const an = NAMES[m.piece.toLowerCase()], dn = NAMES[m.cap.toLowerCase()];
  if (roll){ sfx.move(); showOv('Rolling the dice…', '', '…', () => {}); $('ovB').disabled = true; $('ovS').hidden = true; }
  then(() => showOv(attWins ? an + ' takes ' + dn : an + ' falls', (roll ? diceText(d, roll, playerWins) : died(d) + (playerWins ? 'You won the duel. ' : 'You lost the duel. ' + (d.t > 0 ? howYouDied(bot, bot.hp) + (net ? '' : tipOf(bot.nick)) + '\n' : ''))) + (attWins ? 'The capture goes through.' : 'The ' + dn + ' holds its square.'), 'Continue', () => finishDuel(attWins)));
}

/* ---------- finishers: see finishers.js ----------
   Everybody picks one, and sees the winner's. A duel in a game of chess gets one only when a king falls, unless you want them everywhere. */
const finale = (d, aw) => cfg.finw !== 'off' && !!bot && (d.solo || (d.friend && !(d.rk && !rankLast(d.humanAtt ? aw : !aw))) || cfg.finw === 'all' || (aw ? d.m.cap : d.m.piece).toLowerCase() === 'k');
function myFinisher(){ const mine = FINISHERS.filter(f => owned(f)), f = finisherOf(cfg.fini); return f && owned(f) ? f.id : anyFinisher(mine); }   // Surprise me: one of those you have
const botPaint = () => { const l = PAINTS.filter(p => p.id !== 'factory' && !p.earn); return Math.random() < .25 ? 'factory' : l[Math.floor(Math.random() * l.length)].id; }, botSkin = () => Math.random() < .3 ? someSkin(PAINTS.filter(p => p.id !== 'factory' && !p.earn).map(p => p.id)) : null;   // bots have all of them, except solid gold: they would have to earn that
const actor = f => ({ch:f.ch, mat:f.mat, g:f.g, st:f.st, skin:f.skin, paint:f.isPlayer ? ownRig() : f.paint});
function finishThem(won, after){
  const w = won ? player : bot, l = won ? bot : player, me = 'You', him = net ? net.opp || 'Your opponent' : 'The bot';
  clearField(); playFinisher({id:won ? (net && net.mine) || myFinisher() : (net && finisherOk(net.fini)) || anyFinisher(), win:actor(w), lose:actor(l), at:l.pos, hide:[player.mesh, bot.mesh, player.bub, bot.bub, ...leftovers()], line:won ? 'You finish ' + (net ? him : 'the ' + NAMES[l.t].toLowerCase()) : him + ' finishes you', after});
}
function clearField(loud){ if (gunMesh) gunMesh.visible = false; debris.clear(); clearPops(); tracers.forEach(t => { A.sc.remove(t.l); t.l.geometry.dispose(); }); sparks.forEach(q => A.sc.remove(q.m)); tracers.length = sparks.length = 0; clearMarks(); if (!loud) announcer.hush(); }
const leftovers = () => [...(A.hands || []).flatMap(h => [h.g, h.shade, h.ring]), ...[...(A.tossed || []), ...(A.balls || []), ...(A.booms || [])].map(q => q.g)];   // whatever is still in the air when it ends

/* ---------- killcam: the end of the duel again, slowly, from the side ---------- */
const rec = makeRecorder(); let kc = null;
function startCam(won, after){
  const end = T, from = Math.max(rec.start(), end - LEAD), [me, him] = rec.at(end);
  if (!player.mesh) dress(player, ownRig());
  for (const f of [player, bot]) f.slideT = 0, f.slid = 0, f.net && (f.net.sl = 0); dropMoves(); gunMesh.visible = false; debris.clear(); clearPops(); player.mesh.visible = bot.mesh.visible = true; tracers.forEach(t => A.sc.remove(t.l)); sparks.forEach(q => A.sc.remove(q.m)); tracers.length = sparks.length = 0; clearMarks();
  const los = new THREE.Ray(), a = V3(), b = V3(), hit = V3();
  const clear = (x, y, z, tx, ty, tz) => { a.set(x, y, z); b.set(tx, ty, tz); const d = a.distanceTo(b); los.set(a, b.sub(a).normalize()); return !A.boxes.some(q => q.box.containsPoint(a) || (los.intersectBox(q.box, hit) && hit.distanceTo(a) < d)); };
  kc = {t:from, end, won, after, shots:rec.shotsFrom(from), view:pickView(won ? him : me, won ? me : him, clear), age:0, last:0, burst:false};
  $('duel').classList.add('kc'); $('kcT').textContent = won ? NAMES[bot.t] + ' down' : 'Killed by a ' + NAMES[bot.t].toLowerCase();
  camStep(0);
}
function camStep(dt){
  const k = kc; k.age += dt; k.t += dt * RATE; const t = Math.min(k.t, k.end), pos = rec.at(t);
  [player, bot].forEach((f, i) => { const p = pos[i]; f.mesh.position.set(p.x, p.y, p.z); f.mesh.rotation.set(0, p.yaw, 0); f.low = (p.sh >> 1) / 50; f.hitT = f.tauntT = 0; pose(f); f.bub.visible = !!(p.sh & 1); f.bub.position.set(p.x, p.y + .95, p.z); f.mfT -= dt * RATE; f.mf.visible = f.mfT > 0; if (k.burst && f === (k.won ? bot : player)) f.bub.visible = false; });
  while (k.shots.length && k.shots[0].T <= k.t){
    const s = k.shots.shift(), f = s.mine ? player : bot; f.mfT = .06;
    if (k.age - k.last > .09){ k.last = k.age; sfx.shot(s.k, false, ear(f.mesh.position)); }
    for (const [e, what] of s.ends){ tracer(s.from, e, s.mine ? 0xffd27a : 0xff8a7a, shotsOf(f)); if (what) spark(e, what === 1 ? 0xff5a4a : 0xffd27a); }
  }
  const loser = k.won ? bot : player, over = k.t - k.end;
  if (over > 0){ if (!k.burst){ k.burst = true; const c = loser.mesh.position; for (let i = 0; i < 3; i++) spark(V3(c.x, c.y + loser.h * .6, c.z), 0xff5a4a); loser.pos.copy(c); breakUp(loser, true, k.won ? player : bot); } }
  const v = k.view, a = v.a + (calm.matches ? 0 : (k.age - 1.5) * .07), c = loser.mesh.position;
  cam.position.set(clamp(c.x + Math.sin(a) * v.dist, -11.4, 11.4), v.y, clamp(c.z + Math.cos(a) * v.dist, -11.4, 11.4)); cam.up.set(0, 1, 0); cam.lookAt(c.x, .95, c.z);
  stepFx(dt * RATE); redraw();
  if (k.t >= k.end + TAIL) endCam();
}
function endCam(){ if (!kc) return; const go = kc.after; kc = null; $('duel').classList.remove('kc'); if (go) go(); }
function skipCam(e){ if (!kc || kc.age < .5) return false; if (e) e.preventDefault(); kc.t = kc.end + TAIL; camStep(0); return true; }   // not in the first half second: that click was still meant for the enemy
function closeArena(){   // leave the duel, whatever state it is in
  if (kc) kc.after = null; endCam(); stopFinisher(); stopSprays(); clearMarks(); if (!A) return;
  announcer.hush(); if (duel && duel.mode && duel.mode.stop) duel.mode.stop();
  cam.remove(gunMesh); A.sc.remove(cam); dropArena();
}
function finishDuel(attWins){
  const m = duel.m, res = duel.res; if (net) net.pend = null;
  closeArena(); duel = null; mode = 'board'; $('duel').hidden = true; $('hint').hidden = false; hideOv();
  applyDuel(m, attWins, res); next();
}
function applyDuel(m, attWins, res){
  wrote(S, m, {h:1, s:0, x:0, ...res, w:attWins}); ply++;
  if (attWins){ S = makeMove(S, m); noteSeen(S); sync(m); }
  else {
    const ns = Object.assign({}, S, {b:S.b.slice(), turn:S.turn === 'w' ? 'b' : 'w', ep:-1});
    ns.b[m.from] = ''; if (S.turn === 'b') ns.full = (S.full || 1) + 1; S = ns; noteSeen(S); sync(null, m);
  }
}

/* ---------- online (PeerJS, room code) ---------- */
function remoteUpdate(f, dt){
  const r = f.net, k = 1 - Math.exp(-14 * dt);
  f.pos.lerp(r.pos, k);
  f.yaw += (((r.yaw - f.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * k;
  f.mesh.position.copy(f.pos); f.mesh.rotation.y = f.yaw; lean(f, dt);
  f.mfT -= dt; if (f.mfT <= 0) f.mf.visible = false; if (f.gun){ f.gun.rotation.x += ((r.rl ? -.8 : 0) - f.gun.rotation.x) * Math.min(1, dt * 9); turnGun(f); } settle(f, dt); pose(f);
  f.bub.visible = !!r.sh; f.bub.position.set(f.pos.x, f.pos.y + .95, f.pos.z);
}
const nv = $('nv'), CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const nvMsg = t => { $('nvMsg').textContent = t; };
function gotPing(m){ if (!net) return; if (m.t === 'pg') net.send({t:'po', a:m.a}); else if (Number.isFinite(m.a)){ const d = performance.now() - m.a; if (d >= 0 && d < 60000) net.ms = ago(net.ms, d); } }   // how long a message takes there and back. Somebody on an older version doesn't answer, and then there is nothing to show
setInterval(() => { if (net && net.c) net.send({t:'pg', a:performance.now()}); }, 2000); setInterval(foeBars, 500);
function leaveNet(){
  if (net){ graceEnd(); dropSave(); }
  if (peer){ try { peer.destroy(); } catch (e){} }
  peer = null; net = null; oppReady = false; paintBar();
}
function abortDuel(){
  closeArena();
  duel = null; targets = []; mode = 'board'; $('duel').hidden = true; $('duel').classList.remove('range', 'camp', 'drill', 'mode', 'boss'); $('hint').hidden = false; hideOv(); busy = false;
  if (document.pointerLockElement) document.exitPointerLock();
}
const cleanName = v => /^[A-Za-z0-9_]{3,20}$/.test(String(v || '')) ? String(v) : '';
const NETV = 17;   // goes up when both players need the same version. 2: the themed arenas, 3: duels between friends, 4: reloading, new weapon numbers and free-for-all, 5: eight players, teams and capture the flag, 6: pings, quick messages and the Boneyard, 7: typed chat, 8: gun choices, jump pads, ziplines, cannons and killstreaks, 9: One shot, Infection, Survival with friends and watching, 10: the passes of mods.js, 11: changing guns in a match and throwing things, 12: also in chess duels, and a choice of weapons (rules.js), 13: finishers and sprays, 14: chess with wounds, a clock, a choice of promotion, color and arena (chess-game.js), guns with a best distance, crouch, slide, shove, 15: another host takes over, coming back, the vote, overtime, the crown and zombies with jobs (takeover.js, results.js), 16: painted pieces and throwables, bans and badges in ranked, 17: Promotion, Giant queen and Hide and Seek (promotion.js, giant.js, hide.js) and the Duel cup (cup.js)
const myName = () => { try { return cleanName(localStorage.getItem('chessfile.acct')); } catch (e){ return ''; } };
function makeNet(o){
  return Object.assign({c:null, host:false, code:'', base:'', gid:'', n:1, opp:'', v:0, rig:null, q:[], rx:Date.now(), grace:null, pend:null,
    send(m){ try { if (this.c && this.c.open) this.c.send(m.t === 'who' || m.t === 'go' ? {...m, rb:myCode()} : m); } catch (e){} }}, o);   // rb: for the rank badge, see badge.js
}
function wire(c){   // use this connection for the current game
  const n = net; n.c = c; n.rx = Date.now();
  c.on('data', m => { if (net === n && n.c === c){ n.rx = Date.now(); onNet(m); } });
  const lost = () => { if (net === n && n.c === c) netLost(); };
  c.on('close', lost); c.on('error', lost);
}
function startOnline(color, rules){
  if (home) closeHome(); toHome = false; played('online', true); abortDuel(); HUMAN = color; orb.yaw = color === 'w' ? 0 : Math.PI; nv.hidden = true;
  hideOv(); S = initial(); ply = 0; over = false; net.rules = rules; freshGame(rules); select(-1); sync(); paintBar();
  status(color === 'w' ? 'Connected. You are White, your move' : 'Connected. You are Black');
}
function netLost(){
  if (!net) return;
  if (net.duel && net.duel.rk){ net = null; oppReady = false; return rankCut(); }
  if (net.duel) return friendGone();
  net.c = null; oppReady = false;
  if (!over && known()) return graceStart(net.rx);
  if (over && net.showEnd){ net.iWant = false; net.showEnd(); return paintBar(); }
  leaveNet(); abortDuel(); HUMAN = 'w'; orb.yaw = 0; over = true; status('Opponent left');
  showOv('Opponent left', 'The online game ended. You can start a new game against the bot.', 'New game', () => newGame(true), {text:'Main screen', fn:() => { newGame(true); openHome(); }});
}
function leaveGame(){
  if (net && net.duel) return leaveFriend();
  if (!net){ leaveNet(); return nvMsg('Room closed.'); }   // nobody came, so the game on the board just goes on
  if (net && !over){ if (mode !== 'board') abortDuel(); net.send({t:'resign'}); over = true; report(0); }
  const p = peer; peer = null; setTimeout(() => { try { p && p.destroy(); } catch (e){} }, 400);   // let the last message out
  leaveNet(); abortDuel(); HUMAN = 'w'; orb.yaw = 0; nv.hidden = true; newGame(true); openHome();
}

/* ---------- rated games: both players report the result, and whoever leaves has 30 seconds to come back ---------- */
const SAVE = 'chessfile.fpsnet', REPORTS = 'chessfile.reports', GRACE = 30;   // the main site sends anything left in REPORTS
const known = () => !!(net && net.gid && net.opp && myName() && net.opp.toLowerCase() !== myName().toLowerCase());
const lsRead = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e){ return d; } };
const lsWrite = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e){} };
const dropSave = () => lsWrite(SAVE, null);
function saveNet(){
  if (!known() || over) return;
  lsWrite(SAVE, {host:net.host, code:net.code, base:net.base, gid:net.gid, n:net.n, opp:net.opp, color:HUMAN, S, ply, g:pack(), rules:net.rules, pend:net.pend, t:Date.now()});
}
async function beat(){
  if (!known() || over) return;
  saveNet(); const gid = net.gid;
  try {
    const r = await api('/api/games/beat', 'POST', {gid, kind:'fps', color:HUMAN, opp:net.opp});
    if (net && net.gid === gid && !over && r.status === 'final' && r.reason === 'abandoned' && r.outcome === 'loss') awayTooLong();
  } catch (e){}
}
setInterval(beat, 8000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) beat(); });
setInterval(() => {   // notice a vanished opponent within about 15 seconds
  if (!net || !net.c) return;
  net.send({t:'ka', k:over ? undefined : myTime()});
  if (Date.now() - net.rx > 15000){ const c = net.c; netLost(); try { c.close(); } catch (e){} }
}, 5000);
function awayTooLong(){
  graceEnd(); abortDuel(); net.reported = true; status('You left the game');
  gameOver(0, 'You lose', 'You were away for more than ' + GRACE + ' seconds, so the game counts as a loss.'); track(net.gid);
}
async function report(score){
  dropSave();
  if (!known() || net.reported) return;
  net.reported = true;
  const gid = net.gid, res = score === .5 ? '1/2-1/2' : (score === 1) === (HUMAN === 'w') ? '1-0' : '0-1';
  const body = {gid, kind:'fps', color:HUMAN, result:res, opp:net.opp, plies:ply};
  lsWrite(REPORTS, lsRead(REPORTS, []).filter(x => x.gid !== gid).concat({t:Date.now(), gid, body}).slice(-30));
  track(gid);
  try { await api('/api/games/report', 'POST', body); } catch (e){ if (!e.status || e.status === 401 || e.status >= 500) return; }
  lsWrite(REPORTS, lsRead(REPORTS, []).filter(x => x.gid !== gid));
}
async function track(gid){   // wait for both reports, then show the rating change
  const set = t => { if (net && net.gid === gid && over){ rateText = t; if (!$('ov').hidden && !net.iWant && net.showEnd) net.showEnd(); } };
  set('Updating your rating…');
  for (let i = 0; i < 12; i++){
    await new Promise(r => setTimeout(r, i ? 2500 : 900));
    if (!net || net.gid !== gid) return;
    try {
      const g = ((await api('/api/games?limit=5')).games || []).find(x => x.gid === gid);
      if (g && g.status === 'disputed') return set('The two results did not match, so this game was not rated.');
      if (g && g.status === 'final'){
        const d = g.after - g.before;
        return set(g.rated ? 'Blunderground rating: ' + g.before + ' → ' + g.after + ' (' + (d > 0 ? '+' : '') + d + ')' : g.plies < 4 ? 'Too short to be rated.' : 'This game was not rated.');
      }
    } catch (e){}
  }
  set('Your rating updates once your opponent’s result arrives.');
}
function graceEnd(){ if (net && net.grace){ clearInterval(net.grace.tick); clearInterval(net.grace.dial); net.grace = null; } }
function graceStart(since){
  if (!net || net.grace) return;
  if (mode === 'result' && duel) finishDuel(duel.aw);   // that duel is decided, so it stays decided
  else if (mode !== 'board') abortDuel();               // an unfinished duel is fought again
  if (over || !net) return;
  busy = false; select(-1); saveNet();
  const n = net, g = n.grace = {end:since + GRACE * 1000, claiming:false};
  const tick = () => {
    if (net !== n || n.grace !== g) return;
    const left = Math.max(0, Math.ceil((g.end - Date.now()) / 1000));
    status(left ? (n.back ? 'Reconnecting to ' : 'Waiting for ') + n.opp + '… ' + left + ' s' : n.opp + ' did not come back. Checking the result…');
    if (!left) claim(n, g);
  };
  g.tick = setInterval(tick, 1000); tick();
  if (!n.host){ g.dial = setInterval(() => redial(n), 3000); redial(n); }
}
async function claim(n, g){
  if (g.claiming) return; g.claiming = true;
  try {
    const r = await api('/api/games/claim', 'POST', {gid:n.gid, plies:ply});
    if (net !== n || n.grace !== g) return;
    if (r.ok){
      graceEnd(); dropSave(); n.reported = true; status(n.opp + ' left the game');
      if (r.outcome === 'loss') return awayTooLong();
      gameOver(1, 'You win', n.opp + ' left and did not come back.'); track(n.gid); return;
    }
    await new Promise(r2 => setTimeout(r2, Math.max(1, +r.wait || 2) * 1000));
  } catch (e){
    if (e.status === 409 || e.status === 404){ if (net === n && n.grace === g){ leaveNet(); over = true; status('Opponent left'); showOv('Opponent left', 'The online game ended without a result.', 'New game', () => { HUMAN = 'w'; orb.yaw = 0; newGame(true); }, {text:'Main screen', fn:() => { HUMAN = 'w'; orb.yaw = 0; newGame(true); openHome(); }}); } return; }
    await new Promise(r2 => setTimeout(r2, 3000));
  }
  g.claiming = false;
}
function redial(n){   // the guest calls the host's room again
  if (net !== n || !n.grace || (n.c && n.c.open) || Date.now() - (n.dialAt || 0) < 8000) return;
  n.dialAt = Date.now();
  const old = peer; peer = null; try { old && old.destroy(); } catch (e){}
  const p = peer = new Peer(); p.on('error', () => { n.dialAt = Math.min(n.dialAt, Date.now() - 6000); });
  p.on('open', () => { if (peer !== p || net !== n) return; const c = p.connect('fpschess-' + n.code, {reliable:true}); c.on('open', () => { if (net !== n || !n.grace) return c.close(); wire(c); n.send(backMsg()); }); });
}
const backMsg = () => ({t:'back', v:NETV, gid:net.gid, S, ply, pend:net.pend, g:pack()});
function resumeWith(m){   // both sides compare notes: whoever is further along is right
  graceEnd(); net.v = +m.v || 0; net.back = false; oppReady = false; hideOv();
  if (m.ply > ply && m.S && Array.isArray(m.S.b) && m.S.b.length === 64){ S = m.S; ply = m.ply; net.pend = null; unpack(m.g); } else sameClock(m.g);
  const pend = m.ply === ply ? net.pend || m.pend : net.pend;
  net.pend = null; net.q = []; oppRolled = false; earlyEnd = null; sync(); busy = false; next();
  if (over) return;
  status('Back in the game'); setTimeout(() => { if (net && mode === 'board') refreshStatus(); }, 1500);
  const mv = pend && pmoves(S).find(x => x.from === pend.from && x.to === pend.to && (x.promo || '') === (pend.promo || ''));
  if (mv){ if (pend.a) net.where = {k:ruleKey(mv), a:pend.a}; play(mv); }
}
function hostRoom(code, onOpen, onTaken, friendly){   // friendly: just a duel, no chess
  const p = peer = new Peer('fpschess-' + code);
  p.on('open', () => { if (peer === p && onOpen) onOpen(); });
  p.on('disconnected', () => { if (peer === p) try { p.reconnect(); } catch (e){} });
  p.on('error', e => { if (peer === p) onTaken(e); });
  p.on('connection', c => {
    if (peer !== p){ c.close(); return; }
    if (!net){
      const start = () => {
        if (net) return c.close();
        if (friendly){ net = makeNet({host:true, code}); wire(c); net.send({t:'go', gid:'', u:myName(), v:NETV, duel:1}); nv.hidden = true; return enterFriend(); }
        const base = code + Date.now().toString(36);
        const side = c.metadata && +c.metadata.v >= 14 ? mySide() : 'w', r = myRules();   // somebody on an older version always plays Black
        net = makeNet({host:true, code, base, gid:base}); wire(c); startOnline(side, r); net.send({t:'go', gid:base, u:myName(), v:NETV, c:side === 'w' ? 'b' : 'w', r});
      };
      if (c.open) start(); else c.on('open', start);
      return;
    }
    let ok = false;   // a game is on: only the same opponent may come back
    c.on('data', m => {
      if (ok || !net || net.duel || !m || m.t !== 'back' || m.gid !== net.gid || over) return;
      ok = true; const old = net.c; net.c = null; try { old && old.close(); } catch (e){}
      if (!net.grace) graceStart(Date.now());
      wire(c); net.send(backMsg()); resumeWith(m);
    });
    setTimeout(() => { if (!ok) c.close(); }, 8000);
  });
}
function resumeSaved(sv){
  if (home) closeHome();
  HUMAN = sv.color === 'b' ? 'b' : 'w'; orb.yaw = HUMAN === 'w' ? 0 : Math.PI; S = sv.S; ply = sv.ply; over = false; unpack(sv.g); hideOv(); sync();
  net = makeNet({host:!!sv.host, code:sv.code, base:sv.base, gid:sv.gid, n:sv.n, opp:sv.opp, pend:sv.pend, rules:goodRules(sv.rules), back:true});
  if (net.host){
    const n = net, open = () => { if (net === n) hostRoom(n.code, null, e => { if (e.type === 'unavailable-id') setTimeout(open, 2000); }); };   // the old room can take a moment to free up
    open();
  }
  graceStart(Date.now()); paintBar(); setTimeout(beat, 500);
}

let nvDuel = false;   // what a new room is for: chess, or just a duel
function createRoom(inviteTo, friendly = nvDuel){
  leaveNet(); nvMsg('Creating room…');
  const code = Array.from({length:5}, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  hostRoom(code, () => { nvMsg('Room code: ' + code + '\nOr share this link: ' + location.origin + location.pathname + '?room=' + code + '\nWaiting for a friend to join.' + (friendly ? '' : ' ' + (cfg.side === 'any' ? 'Chance decides who plays White.' : 'You play ' + SIDES[cfg.side] + '.'))); if (inviteTo) sendInvite(inviteTo, code); },
    e => { if (!net) e.type === 'unavailable-id' ? createRoom(inviteTo, friendly) : nvMsg('Could not create the room (' + e.type + ').'); }, friendly);
}
function joinRoom(code, watch){   // watch: not to play
  leaveFfa();
  code = (code || '').trim().toUpperCase(); if (code.length !== 5) return nvMsg('Enter the 5-character room code.');
  leaveNet(); nvMsg('Connecting…');
  peer = new Peer();
  peer.on('open', () => { const c = peer.connect('fpschess-' + code, {reliable:true, metadata:{watch:watch ? 1 : 0, v:NETV}}); c.on('open', () => { if (net) return; net = makeNet({code}); wire(c); }); setTimeout(() => { if (!net && peer) nvMsg('Could not reach that room. Check the code and try again.'); }, 12000); });
  peer.on('error', e => nvMsg(e.type === 'peer-unavailable' ? 'No room with that code.' : 'Connection problem (' + e.type + ').'));
}
function drain(){
  if (!net || !net.q.length || mode !== 'board' || busy || net.grace) return;
  onNet(net.q.shift()); if (net && mode === 'board' && !busy) setTimeout(drain, 0);
}
function onNet(m){
  if (!m || !net) return; if ((m.t === 'who' || m.t === 'go') && !m.ffa) rankOf(cleanName(m.u), codeOk(m.rb));
  if (net.duel && net.duel.rk && ['pick', 'dgo', 'bye', 'resign', 'move', 'new', 'back', 'roll', 'rule', 'flag', 'where'].includes(m.t)) return;   // ranked: the server says these things
  switch (m.t){
    case 'go':
      if (net.duel && net.duel.rk){ if (net.host) break; net.v = +m.v || 0; net.send({t:'who', u:myName(), v:NETV}); rankLinked(); break; }
      if (m.ffa){ const n = net, p = peer; net = null; peer = null; paintBar(); if (m.full){ nvMsg('That room is full, and so is the crowd around it.'); return setTimeout(() => p && p.destroy(), 300); } nv.hidden = true; n.send({t:'who', u:myName(), v:NETV}); return ffaJoined(n.c, p, n.code, cleanName(m.u), +m.v || 0); }
      if (m.duel){ net.opp = cleanName(m.u); net.v = +m.v || 0; net.send({t:'who', u:myName(), v:NETV}); nv.hidden = true; enterFriend(); break; }
      net.base = net.gid = /^[A-Za-z0-9]{6,30}$/.test(String(m.gid || '')) ? m.gid : ''; net.opp = cleanName(m.u); net.v = +m.v || 0;
      net.send({t:'who', u:myName(), v:NETV}); startOnline(net.v >= 14 && m.c === 'w' ? 'w' : 'b', net.v >= 14 && m.r ? goodRules(m.r) : null); setTimeout(beat, 600); break;
    case 'pick': if (net.duel){ net.duel.opp = isPiece(m.p) ? m.p : null; if (!soloP.hidden) paintSolo(); friendStart(); if (net && mode === 'result' && !kc && !$('ov').hidden && net.duel.showEnd) net.duel.showEnd(); } break;
    case 'rule': if (net.host) break; net.rule = {k:+m.k || 0, w:ruleOk(m.w)}; if (A && duel && duel.m && !duel.friend && !duel.over && ruleKey(duel.m) === net.rule.k) setRule(net.rule.w); break;
    case 'dgo': if (net.duel && !net.host) friendDuel(m); break;
    case 'bye': if (net.duel) friendGone(); break;
    case 'chat': hostGot(1, {x:m.x}); break;
    case 'who':
      if (net.duel && net.duel.rk){ if (net.host){ net.v = +m.v || 0; rankLinked(); } break; }
      if (net.duel){ net.opp = cleanName(m.u); net.v = +m.v || 0; if (net.v < 4){ net.send({t:'resign'}); friendGone(oppName() + ' has an older version'); break; } status('Duel against ' + (net.opp || 'a friend')); paintSolo(); break; }
      net.v = +m.v || 0; if (net.host && net.v < 14 && G.r.n){ net.rules = null; plainGame(); } if (net.host && !net.opp){ net.opp = cleanName(m.u); setTimeout(beat, 300); } break;
    case 'flag': if (over) break; if (mode !== 'board') abortDuel(); status('Your opponent ran out of time'); gameOver(1, 'You win', 'Your opponent ran out of time.'); break;
    case 'ka': theirClock(m.k); break;
    case 'where': gotWhere(m); break;
    case 'back': if (net.grace && m.gid === net.gid) resumeWith(m); break;
    case 'resign':
      if (over) break;
      if (mode !== 'board') abortDuel();
      status('Your opponent resigned'); gameOver(1, 'You win', 'Your opponent resigned.'); break;
    case 'move': case 'new':
      if (mode !== 'board' || busy){ net.q.push(m); break; }   // wait until our own duel screen is done
      if (m.t === 'new'){ if (over && m.n === net.n + 1){ net.oppWants = true; if (net.iWant) newGame(true); else if (net.showEnd) net.showEnd(); } }
      else { const mv = pmoves(S).find(x => x.from === m.m.from && x.to === m.m.to && (x.promo || '') === (m.m.promo || '')); if (mv && S.turn !== HUMAN && !over){ pressClock(S.turn, Number.isFinite(m.k) ? m.k : undefined); play(mv); } }
      break;
    case 'pg': case 'po': gotPing(m); break;
    case 'paint': net.rig = gotLook(net.rig, m.p); if (A && bot && bot.mesh) arm(bot, net.rig); break;
    case 'gpi': gotPic(net.rig, m.k, m.b); break;
    case 'insp': if (A && duel && bot && !duel.over) shownOff(bot); break;
    case 'ready': net.rig = gotLook(net.rig, m.p); net.fini = finisherOk(m.x); if (duel && !net.host && !duel.friend && net.v >= 12) setRule(ruleOk(m.w)); if (A && bot && bot.mesh){ if (newRules()) regun(bot, m.g); else arm(bot, net.rig); } oppReady = true; tryStart(); break;
    case 'st': if (A && bot && bot.net){ const r = bot.net; r.pos.set(m.x, m.y, m.z); r.yaw = m.yaw; r.sh = m.sh; r.rl = m.rl; r.sc = m.sc; takeFlags(r, m.lo | 0); steady(bot, bot.ok); bot.hp = health(bot, m.hp); } break;
    case 'dmg': if (A && duel && !duel.over && mode === 'duel'){ const d = hits(bot, m, bot.ok); if (d){ duel.by = m.w === 2 ? bot.t : ''; duel.shoved = m.w === 3; hurt(player, d, bot); if (m.w === 3) knock(player, bot); } } break;
    case 'act': if (A && duel && bot && !duel.over && mode === 'duel') act(bot, m.k | 0), !m.k && sfx.shove(ear(bot.pos)); break;
    case 'mod': if (A && duel && bot) facing(m, bot); break;
    case 'spi': case 'spr': if (A && duel) sprayDuel(m); break;
    case 'gun': if (A && duel && bot) swapTo(bot, m.g, true); break;
    case 'toss': if (A && duel && bot && !duel.over && canToss(bot) && [m.p, m.v].every(l => Array.isArray(l) && l.length === 3 && l.every(n => Number.isFinite(n) && Math.abs(n) < 60))) fly(bot, V3(...m.p), V3(...m.v), false); break;
    case 'shot': if (A && duel){ const a = V3(...m.a); sfx.shot(m.k, false, ear(bot.pos)); bot.mf.visible = true; bot.mf.rotation.z = Math.random() * 6; bot.mfT = .06; for (const e of m.e) tracer(a, V3(...e), bot.st.col || 0xff8a7a, shotsOf(bot)); enough(bot); rec.shot({T, mine:false, k:m.k, from:a, ends:m.e.map(e => [V3(...e), 0])}); } break;
    case 'wall': if (A) A.addBox(m.x, m.z, m.hx, m.hz, 2.2, 0x5a6270).exp = T + 6; break;
    case 'dead': if (A && duel && net.host) bot.hp = 0; break;
    case 'end':
      if (duel && duel.rk && !duel.over){ if (net.host || !A) break; if (m.aw && player.hp > 0 && duel.t > 3 && !duel.dead) return rankObject(); m = {aw:!!m.aw}; }   // you are standing there in good health
      if (A && duel && !duel.over) endDuel(!!m.aw, +m.roll || 0, m);
      else if (!A && m.roll && net.q.length) earlyEnd = {aw:!!m.aw, roll:+m.roll, h:m.h};   // the capture itself is still waiting for its turn here
      break;
    case 'roll': if (net.host){ if (A && duel && (mode === 'intro' || mode === 'wait')) rollDuel(); else if (!A) oppRolled = true; } break;
  }
}
function openOnline(friendly){ freshBadge();
  if (mode !== 'board' || rankBusy()) return; leaveFfa();
  if (friendly !== nvDuel && peer && !net) leaveNet();   // the open room was for the other kind of game
  if (!peer || friendly !== nvDuel) nvMsg(friendly ? 'Create a room and send the code to a friend, or invite them below. No chess, and no ratings. Both of you pick a piece in secret.' : 'Create a room and send the code to a friend, or enter a code to join theirs. Whoever creates the room decides the color, the clock and the rest.');
  nvDuel = friendly; $('nvWL').hidden = friendly; $('nvG').hidden = friendly; showGame($('nvS'), $('nvC'), $('nvH')); $('nvW').value = cfg.rule; $('nvT').textContent = friendly ? 'Just duel' : home ? 'Chess' : 'Play online'; $('nvWho').hidden = !home; $('nvMan').textContent = friendly ? 'A friend' : 'Online'; nv.hidden = false; frLoad();
}
$('onlineBtn').onclick = () => openOnline(false);
$('nvCreate').onclick = () => createRoom();
$('nvJoin').onclick = () => joinRoom($('nvCode').value);
$('nvClose').onclick = () => { nv.hidden = true; };
$('nvLeave').onclick = () => {
  if (!net && !peer) return nvMsg('You are not in an online game.');
  if (net && !over && !confirm('Leaving counts as resigning. Leave this game?')) return;
  leaveGame();
};

/* ---------- friends: uses the site's login, friends list, invites and live connection ---------- */
async function api(path, method, data){
  const o = {method:method || 'GET', credentials:'same-origin', headers:{}};
  if (data){ o.headers['content-type'] = 'application/json'; o.body = JSON.stringify(data); }
  const r = await fetch(path, o); let j = {}; try { j = await r.json(); } catch (e){}
  if (!r.ok){ const e = new Error(j.error || 'Something went wrong.'); e.status = r.status; throw e; }
  return j;
}
let fr = null, frErr = 0, ws = null, wsTries = 0, wsTimer = 0, wsPing = 0, lastSt = '', curInv = null;
const presence = new Map(), shownInv = new Set();
const ROOMS = {ffa:'Free-for-all', team:'Team deathmatch', flags:'Capture the flags', one:'One shot', promo:'Promotion', zom:'Infection', giant:'Giant queen', hide:'Hide and Seek', coop:'Co-op Survival', cup:'Duel cup'}; let lastRoom = '';
const liveShare = (() => { try { const o = JSON.parse(localStorage.getItem('chessfile.live') || '{}'); return o.show !== false && o.watch !== false; } catch (e){ return true; } })();
const liveHide = (() => { try { return JSON.parse(localStorage.getItem('chessfile.live') || '{}').show === false; } catch (e){ return false; } })();
const STATUS = {online:'Online', playing:'In a game', puzzles:'Solving puzzles', battle:'In a Puzzle Battle', analysis:'Analysing', watching:'Watching a game'};
const roomLink = code => location.origin + location.pathname + '?room=' + code;
function sendInvite(name, code){
  api('/api/invite', 'POST', {username:name, kind:'fps', code})
    .then(() => nvMsg('Invited ' + name + '. Waiting for them to join.\nRoom code: ' + code))
    .catch(e => nvMsg('Could not send the invite' + (e.message ? ' (' + e.message + ')' : '') + '.\nShare the room code instead: ' + code + '\nLink: ' + roomLink(code)));
}
function inviteFriend(name){ if (net) return nvMsg('You are already in an online game.'); createRoom(name); }
function acceptInvite(inv){
  api('/api/invite/dismiss', 'POST', {id:inv.id}).catch(() => {});
  if (fr) fr.invites = fr.invites.filter(i => i.id !== inv.id);
  $('inv').hidden = true; nv.hidden = false; joinRoom(inv.code); frRender();
}
function dismissInvite(inv){
  if (fr) fr.invites = fr.invites.filter(i => i.id !== inv.id);
  api('/api/invite/dismiss', 'POST', {id:inv.id}).catch(() => {}); frRender(); frBanner();
}
async function frLoad(){
  try { fr = await api('/api/friends'); fr.friends = fr.friends || []; fr.invites = fr.invites || []; frErr = 0; }
  catch (e){ fr = null; frErr = e.status || 1; }
  frRender(); frBanner(); friendRooms(); if (fr) connectLive();
}
function frBanner(){
  const b = $('inv');
  if (curInv && !(fr && fr.invites.some(i => i.id === curInv.id))){ b.hidden = true; curInv = null; }
  const inv = fr && fr.invites.find(i => i.kind === 'fps' && !shownInv.has(i.id));
  if (!inv || net || ffaBusy() || rankBusy() || mode !== 'board') return;
  shownInv.add(inv.id); curInv = inv; $('invT').textContent = inv.name + ' invited you to Blunderground.'; b.hidden = false;
  $('invJ').onclick = () => acceptInvite(inv); $('invN').onclick = () => { b.hidden = true; dismissInvite(inv); };
}
function frRender(){
  const box = $('nvFr'); box.textContent = '';
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const btn = (label, fn, cls) => { const b = el('button', label, cls); b.type = 'button'; b.onclick = fn; return b; };
  const row = (name, sub, btns, on) => { const r = el('div', null, 'fRow'), g = el('div', null, 'fGrow'); g.append(el('b', name), el('span', sub)); r.append(el('span', null, 'dot' + (on ? ' on' : '')), g, ...btns); box.appendChild(r); };
  if (!fr){ box.appendChild(el('p', frErr === 401 ? 'Sign in to invite your friends. A code works without an account.' : 'Friends are not available right now.')); if (frErr === 401) box.append(signBtn()); return; }
  const invs = fr.invites.filter(i => i.kind === 'fps');
  if (invs.length){ box.appendChild(el('h3', 'Invites')); for (const i of invs) row(i.name, 'Blunderground', [btn('Join', () => acceptInvite(i), 'go'), btn('Dismiss', () => dismissInvite(i))], true); }
  box.appendChild(el('h3', 'Friends (' + fr.friends.length + ')'));
  if (!fr.friends.length) box.appendChild(el('p', 'No friends yet. Add them from the main site.'));
  const pr = f => presence.get(f.name.toLowerCase());
  for (const f of fr.friends.slice().sort((a, b) => (pr(b) ? 1 : 0) - (pr(a) ? 1 : 0))){
    const p = pr(f); row(f.name, p && p.room ? roomText(p.room) : p ? STATUS[p.status] || 'Online' : 'Offline', [...(p && p.room ? roomBtns(p.room) : []), btn('Invite', () => inviteFriend(f.name), p && !p.room ? 'go' : '')], !!p);
  }
}
function connectLive(){
  if (ws || typeof WebSocket === 'undefined') return;
  let sock; try { sock = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/live?hide=' + (liveHide ? 1 : 0) + '&share=0'); } catch (e){ return; }
  ws = sock;
  sock.onopen = () => { wsTries = 0; lastSt = lastRoom = ''; clearInterval(wsPing); wsPing = setInterval(() => { try { sock.send('ping'); } catch (e){} }, 25000); liveStatus(); rankHello(); };
  sock.onmessage = ev => {
    if (ev.data === 'pong') return; let m; try { m = JSON.parse(ev.data); } catch (e){ return; }
    if (m.t === 'rk') rankMsg(m);
    else if (m.t === 'presence'){ if (m.online) presence.set(String(m.name).toLowerCase(), {status:m.status, room:m.fps && typeof m.fps.code === 'string' ? m.fps : null}); else presence.delete(String(m.name).toLowerCase()); if (!nv.hidden) frRender(); friendRooms(); }
    else if (m.t === 'poke') frLoad().then(() => { if (m.what === 'friends' && ws === sock && sock.readyState === 1) sock.send(JSON.stringify({t:'refresh'})); });
  };
  sock.onclose = () => { if (ws === sock) ws = null; clearInterval(wsPing); presence.clear(); friendRooms(); if (!nv.hidden) frRender(); if (fr){ clearTimeout(wsTimer); wsTimer = setTimeout(connectLive, Math.min(30000, 1500 * Math.pow(2, wsTries++))); } };
}
function liveStatus(){
  if (!ws || ws.readyState !== 1) return;
  const st = net || ffaBusy() || rankBusy() ? 'playing' : 'online'; if (st !== lastSt){ lastSt = st; try { ws.send(JSON.stringify({t:'status', s:st})); } catch (e){} }
  const rm = liveShare ? openRoomInfo() : null, k = rm ? JSON.stringify(rm) : ''; if (k !== lastRoom){ lastRoom = k; try { ws.send(JSON.stringify({t:'fps', room:rm})); } catch (e){} }   // so that friends can join or watch
}
/* friends who are online, on the main screen: join or watch their room, or challenge them to a duel */
const roomText = r => (ROOMS[r.kind] || 'Blunderground') + (r.on ? ', ' : ', in the lobby, ') + r.n + ' of ' + r.max;
function roomBtns(r){ const b = (x, w, cls) => { const e = document.createElement('button'); e.type = 'button'; e.textContent = x; e.className = cls; e.onclick = () => { if (net || mode !== 'board') return; $('nvCode').value = r.code; nv.hidden = false; joinRoom(r.code, w); }; return e; }; return r.n < r.max ? [b('Join', false, 'go'), b('Watch', true, '')] : [b('Watch', false, 'go')]; }   // full: you watch, and get the first place that comes free
function friendRooms(){
  const box = $('modesFr'), l = [...presence].sort(([a, p], [b, q]) => !!q.room - !!p.room || (p.status === 'playing') - (q.status === 'playing') || a.localeCompare(b)), k = JSON.stringify([l, fr && fr.friends.map(f => f.name)]); if (box.dataset.k === k) return; box.dataset.k = k; box.textContent = ''; if (!l.length && !(ws && fr && fr.friends.length)) return;
  const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; }; if (!l.length) return void box.append(el('p', 'None of your friends are online.')); box.append(el('h3', 'Friends online'));
  for (const [n, p] of l){ const d = el('div'), t = el('span'), f = fr && fr.friends.find(x => x.name.toLowerCase() === n), name = f ? f.name : n, b = el('button', NO_MOUSE ? 'Invite' : 'Duel', p.status === 'online' && !p.room ? 'go' : ''); b.type = 'button'; b.setAttribute('aria-label', (NO_MOUSE ? 'Invite ' : 'Duel ') + name);
    b.onclick = () => { if (net || mode !== 'board') return; openOnline(!NO_MOUSE); createRoom(name, !NO_MOUSE); $('nvClose').focus(); };   // a phone has no aim, so there it is a game of chess
    t.append(el('b', name), ' ' + (p.room ? roomText(p.room) : STATUS[p.status] || 'Online')); d.append(el('i', null, 'dot' + (p.status === 'online' ? ' on' : '')), t, ...(p.room ? roomBtns(p.room) : [b])); box.append(d); }
}
setInterval(liveStatus, 2000); setInterval(() => { if (!document.hidden) frLoad(); }, 10000);

/* ---------- duel input ---------- */
/* An action can have two keys. The second one counts as the first from here on, so everything else only has to know cfg.keys. */
const held = new Set(), prime = c => { for (const a in cfg.keys2) if (cfg.keys2[a] === c) return cfg.keys[a]; return c; };
const usesCtrl = () => [cfg.keys, cfg.keys2].some(o => Object.values(o).some(c => /^Control/.test(c)));
addEventListener('keydown', e => { const code = prime(e.code); held.add(e.code); K[code] = true;
  if ((kc || finishRunning()) && ['Space', 'Enter', 'Escape'].includes(e.code)) return void (kc ? skipCam(e) : skipFinisher(e));
  if (mode !== 'duel' || paused) return;   // on a menu, Space and the rest belong to its buttons
  if (e.code === 'Escape' && document.pointerLockElement !== canvas) return pauseDuel();   // the browser never gave us the mouse, so it will not report Esc either
  if (!e.repeat && /^Digit[1-3]$/.test(e.code) && tauntPick(+e.code[5])) return;
  if (duel.range && !e.repeat && /^Digit[1-6]$/.test(e.code)) return duel.camp || duel.drill ? undefined : rangePiece('pnbrqk'[e.code[5] - 1]);
  if (duel.mode && !e.repeat && /^Digit[1-6]$/.test(e.code)) return duel.mode.key(+e.code[5]);
  if (duel.mode && duel.mode.press && !e.repeat && duel.mode.press(code, e.shiftKey, e.code)) return e.preventDefault();
  if (net && !e.repeat && /Enter$/.test(e.code) && openChat()) return e.preventDefault();
  if (duel.drill && [cfg.keys.toss, cfg.keys.shove, cfg.keys.ab, cfg.keys.use].includes(code)) return;   // only the gun
  if (!e.repeat && /^Digit[1-3]$/.test(e.code) && swapKey(e.code[5] - 1)) return; if (code === cfg.keys.toss && !e.repeat && player && !player.dead) toss(player); if (code === cfg.keys.spray && !e.repeat) spray(); if (code === cfg.keys.look && !e.repeat) showOff(); if (code === cfg.keys.duck && !e.repeat) duckKey(true); if (code === cfg.keys.shove && !e.repeat && player && !player.dead && !(MOD.own && MOD.own.uses && MOD.own.uses(e.code))) shove(player); if (code === cfg.keys.taunt && !e.repeat) tauntKey();
  if (code === cfg.keys.rl && !e.repeat) reload(player); if (code === cfg.keys.use && !e.repeat && player && !player.dead) use(player);
  if (code === cfg.keys.ab && !e.repeat) wantAb = true; if (code === cfg.keys.scope && !e.repeat) scopeKey(true);
  if (e.code === 'Space' || ((!e.ctrlKey || usesCtrl()) && !e.metaKey && Object.values(cfg.keys).includes(code))) e.preventDefault();   // no scrolling and no quick search while you fight
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') nudgeSens(e.code === 'BracketRight' ? .05 : -.05);
});
addEventListener('keyup', e => { const code = prime(e.code); held.delete(e.code); K[code] = [...held].some(c => prime(c) === code); if (code === cfg.keys.scope) scopeKey(false); if (code === cfg.keys.duck) duckKey(false); if (mode === 'duel' && !paused && /^Alt/.test(e.code)) e.preventDefault(); });   // Alt would open the menu of the browser
addEventListener('beforeunload', e => { if (mode === 'duel' && !paused && !duel.over && usesCtrl() && held.size) e.preventDefault(); });   // Ctrl and W close the tab, and no page can stop that. This at least asks first
const letGo = () => { held.clear(); for (const k in K) K[k] = false; firing = false; scopeOff(); duckOff(); }; addEventListener('blur', letGo);   // of every key and the trigger
addEventListener('mousemove', e => {
  if (mode !== 'duel' || paused || document.pointerLockElement !== canvas) return;
  if (skipMove > 0){ skipMove--; return; }
  if (Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return;   // ignore browser glitches that would snap the view
  const z = scopeMag(), k = LOOK * cfg.sens / z * (z > 1 ? cfg.zs / 100 : 1);   // through the scope everything moves faster, so the mouse does less
  swing.x = clamp(swing.x - e.movementX * .00035, -.05, .05); swing.y = clamp(swing.y + e.movementY * .00035, -.04, .04);
  player.yaw -= e.movementX * k; player.pitch = clamp(player.pitch - e.movementY * k * (cfg.invert ? -1 : 1), -1.4, 1.4);
});
addEventListener('mousedown', e => { if (kc || finishRunning()){ if (e.target === canvas) kc ? skipCam(e) : skipFinisher(e); return; }
  if (mode === 'duel' && !paused && document.pointerLockElement !== canvas && e.target === canvas) return lockPointer();   // browsers refuse the lock just after Esc, so a click asks again
  if (mode === 'duel' && !paused && document.pointerLockElement === canvas){ if (camSkip()) return; if (duel.mode && duel.mode.click && duel.mode.click(e.button)) return; if (e.button === 0) firing = true; if (e.button === 2){ if (player.st.scope && cfg.rclick === 'scope') scopeKey(true); else wantAb = true; } } });
for (const [ev, key] of [['mousedown', 'keydown'], ['mouseup', 'keyup']]) addEventListener(ev, e => { const c = MOUSE[e.button]; if (!c || mode !== 'duel') return; e.preventDefault(); if (!paused || ev === 'mouseup') dispatchEvent(new KeyboardEvent(key, {code:c, cancelable:true})); });   // the extra buttons of a mouse are keys like any other
addEventListener('wheel', e => { if (mode === 'duel' && !paused && e.ctrlKey) e.preventDefault(); }, {passive:false});   // with Ctrl held down it would zoom the page
let wheelT = 0; addEventListener('wheel', e => { if (mode !== 'duel' || paused || document.pointerLockElement !== canvas || !e.deltaY || performance.now() < wheelT) return; wheelT = performance.now() + 140; swapTurn(e.deltaY > 0 ? 1 : -1); }, {passive:true});   // a touchpad sends a lot of these for one swipe
addEventListener('mouseup', e => { if (e.button === 0) firing = false; if (e.button === 2 && cfg.rclick === 'scope') scopeKey(false); });

/* ---------- settings page: see settings.js ---------- */
let setBack = null, sensT = 0, xhWas = '';
const setUI = settingsPage(setP, {go:id => tab(id), pals:PALS, cfg:() => cfg, set:(o, t) => setCfg(o, t), def:SET_DEF, bots:BOTS, arenas:EXTRA, boards:BOARDS, finishes:FINISHES, sets:PIECES, mouse:!NO_MOUSE, canRange:() => mode === 'board' && !net,
  act:{done:() => closeSet(), range:() => startRange(), sound:() => sfx.hit(), gun:() => { sfx.volume(cfg.vol * cfg.vg / 1e4); sfx.shot('n', true); }, voice:() => announcer.speak('Checkmate', {soon:true}), view:() => { orb.yaw = HUMAN === 'w' ? 0 : Math.PI; orb.pitch = VIEW.tilt; orb.dist = VIEW.zoom; setCfg({...VIEW}); }}});
function drawXh(hit, o){ const red = hit || (o && o.over) ? loud(foeCol(), cfg.xc) : '', open = o ? o.open : 0, k = [hit, red, open, cfg.xk, cfg.xs, cfg.xg, cfg.xw, cfg.xd, cfg.xa, cfg.xo, cfg.xc, cfg.xp].join(); if (k !== xhWas){ xhWas = k; $('xh').innerHTML = crosshair(cfg, red, open); $('scope').classList.toggle('hit', !!hit); } }
function setCfg(o){   // change some settings, apply them now and remember them
  const was = cfg; cfg = cleanSet(Object.assign({}, cfg, o)); easiest = ply ? Math.min(easiest, BOTS[cfg.bot].elo) : BOTS[cfg.bot].elo; lsWrite(SETKEY, cfg); paintSet();
  const ch = (...k) => k.some(x => cfg[x] !== was[x]); if (ch('hud', 'pal', 'ca', 'cb', 'ce')) sizeHud(); if (demo) demoSet(ch); else if (A) redraw();
  if (ch('gfx')){ slow = slowB = 1; resize(); } if (ch('motion')) still = false;
  if (ch('set')) loadSet(cfg.set);
  if (ch('bg', 'shadows', 'light', 'fin', 'pw', 'pb', 'board', 'bl', 'bd', 'letters')) setScene();
  if (ch('bg', 'trophies', 'board')) trophies(); if (ch('lastmv')) layTiles(); if (ch('dots') && mode === 'board') select(sel);
  if (duel && player && $('abN').textContent) $('abN').textContent = ABN[player.st.ab] + abKeys();
}
function paintSet(){
  setUI.paint(); drawXh(hitT > 0); sfx.volume(cfg.vol * cfg.vg / 1e4); $('muteBtn').textContent = $('ovMute').textContent = 'Sound: ' + (cfg.muted ? 'off' : 'on'); soundText(); music.check();
}
function openSet(){
  if (mode === 'duel' && !paused && !duel.over) pauseDuel();
  setBack = document.activeElement; started = true; setP.hidden = false; document.body.classList.toggle('setOnBoard', mode === 'board' || innerWidth > 1000); paintSet(); setUI.go(setUI.now()); if (show) resize(); shiftView(); setUI.focus();
}
function closeSet(){ setP.hidden = true; dropDemo(); document.body.classList.remove('setOnBoard'); if (home) redress(); shiftView(); if (setBack && setBack.isConnected) setBack.focus(); }
function nudgeSens(d){
  if (cfg.sens + d < .3) d = Math.sign(d) * .01; setCfg({sens:Math.round((cfg.sens + d) * 1000) / 1000});
  $('sensN').textContent = 'Sensitivity ' + cfg.sens.toFixed(2); $('sensN').hidden = false;
  clearTimeout(sensT); sensT = setTimeout(() => { $('sensN').hidden = true; }, 1200);
}
$('setBtn').onclick = $('hmSet').onclick = $('ovS').onclick = openSet; $('ovX').onclick = leaveSide;
addEventListener('keydown', e => { if (e.code !== 'Escape') return; if (!setP.hidden) closeSet(); else if (!paintP.hidden) closePaint(); else if (!soloP.hidden) closeSolo(); else if (!$('rec').hidden) $('recNo').click(); else if (menuBack()){} else if (!$('surv').hidden) $('survNo').click(); else if (!$('rank').hidden) closeRanked(); else if (!nv.hidden && home) nv.hidden = true; else if (!home && mode === 'board' && !net && $('ov').hidden && $('ffa').hidden) openHome(); });
$('soloAr').add(new Option('Surprise me', 'any')); for (const k in EXTRA) $('soloAr').add(new Option(EXTRA[k], k));

/* ---------- just duel panel ---------- */
solo = (() => { const o = lsRead(SOLOKEY, {}), ok = v => typeof v === 'string' && v.length === 1 && 'pnbrqk'.includes(v); return {me:ok(o.me) ? o.me : 'n', foe:ok(o.foe) || o.foe === '?' ? o.foe : 'b', lv:Object.hasOwn(BOTS, o.lv) ? o.lv : 'normal', w:choiceOk(o.w)}; })();
const GLYPH = {p:'\u265F', n:'\u265E', b:'\u265D', r:'\u265C', q:'\u265B', k:'\u265A'};
/* a row of pieces to pick one from. pick(t): one was chosen. Mark the chosen one with markPick() */
function pieceRow(id, list, pick){ for (const t of list){
  const b = document.createElement('button'), n = t === '?' ? 'Random' : NAMES[t], i = document.createElement('i'); b.type = 'button'; b.dataset.t = t; b.setAttribute('role', 'radio'); i.textContent = t === '?' ? '?' : GLYPH[t] + '\uFE0E'; b.append(i, n);
  b.onclick = () => pick(t); $(id).appendChild(b);
}
  $(id).addEventListener('keydown', e => {   // arrow keys, as in any other choice of one
  const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.code]; if (!d) return; e.preventDefault();
  const all = [...$(id).children], n = all[(all.indexOf(document.activeElement) + d + all.length) % all.length]; n.click(); n.focus();
  });
}
const markPick = (id, t) => { for (const b of $(id).children){ const on = b.dataset.t === t; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } };
function gunRow(box, t, picked, locked){   // the guns of piece t, to pick one from. picked(): after a new choice
  const now = gunOf(t); box.textContent = ''; box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', NAMES[t] + ', gun');
  ARMS[t].forEach((st, g) => { const b = document.createElement('button'), n = document.createElement('b'), d = document.createElement('small'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', g === now); b.tabIndex = g === now ? 0 : -1; b.disabled = !!locked; n.textContent = st.gun; d.textContent = st.note; b.append(n, d, gunBars(st));
    b.onclick = () => { if (g === gunOf(t)) return; pickGun(t, g); gunRow(box, t, picked, locked); box.children[g].focus(); if (picked) picked(); }; box.append(b); });
  box.onkeydown = e => { const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.code]; if (!d) return; e.preventDefault(); const l = box.children, i = [...l].indexOf(document.activeElement); if (i >= 0) l[(i + d + l.length) % l.length].click(); };
}
pieceRow('soloMe', 'pnbrqk', t => setSolo({me:t})); pieceRow('soloFoe', 'pnbrqk?', t => setSolo({foe:t}));
for (const k in BOTS) $('soloLv').add(new Option(BOTS[k].name, k));
fillRules($('soloW')); $('soloW').onchange = e => setSolo({w:e.target.value}); fillRules($('nvW')); $('nvW').onchange = e => setCfg({rule:e.target.value}); $('soloLv').onchange = e => setSolo({lv:e.target.value}); $('soloAr').onchange = e => { setCfg({arena:e.target.value}); paintSolo(); };
$('soloGo').onclick = startSolo; $('soloNo').onclick = () => net && net.duel ? leaveFriend() : closeSolo();
$('soloFr').onclick = () => { closeSolo(); openOnline(true); }; $('soloPaint').onclick = () => openPaint();

/* ---------- the modes without chess ---------- */
chessGameReady(); recordReady(); chatReady(); modsReady(); rankSetup(); drillReady(); menuReady(); $('modesBtn').onclick = openHome;
function enterMode(m, set){   // start one. m: {rivals, strike, update, title, live, pauseText, leave, key, ...}, see survival.js
  if (mode === 'board') sideShow(); else { hideOv(); if (duel) duel.mode = null; closeArena(); }
  $('duel').classList.remove('boss'); openArena(null, set); A.nav = makeNav(A); player = bot = null; duel = {mode:m, w:set && set.w || 'all', t:0, over:false};
  $('duel').classList.add('mode'); $('duel').hidden = false; $('hint').hidden = true; mode = 'duel';
}
function become(t, x, z, yaw, o){   // the player is this piece now
  if (player){ cam.remove(gunMesh); A.sc.remove(player.bub); if (player.mesh) A.sc.remove(player.mesh); }
  player = mkFighter(HUMAN === 'w' ? t.toUpperCase() : t, true, x, z, yaw, null, o); mountGun(); freshLife(); kick = climb.p = climb.y = 0; wantAb = false; ammoWas = null;
  $('pName').textContent = 'You \u00b7 ' + NAMES[t]; $('abN').textContent = ABN[player.st.ab] + abKeys(); return player;
}
function modeOver(won){ duel.over = true; duel.won = won; mode = 'result'; firing = false; (won ? sfx.win : sfx.lose)(); if (document.pointerLockElement) document.exitPointerLock(); }
function leaveMode(){ abortDuel(); status(statusWas); wake(); }
const showOnly = () => { duel.over = true; mode = 'result'; };   // an arena in which nobody plays, for the Locker
const setBoss = f => { bot = f; $('duel').classList.toggle('boss', !!f); };

/* ---------- the main screen: menu.js is the page, battle.js the fight behind it ----------
   While it is open mode stays 'board', and the chess game waits underneath. Panels open on top and the page hides while one is up (see #modes in fps.html).
   The fight has an arena, a duel and a clock of its own. within() puts them in the place of the real ones for as long as something in it is worked out or drawn,
   so nothing else ever sees them, and it makes no sound. */
const SHOW_MS = 30, wake = () => { if (toHome) openHome(); else if (!net && !over && S.turn !== HUMAN) botSoon(); };   // wake: a side mode is over, back to wherever it was started
let showAt = 0, showN = 0, showMs = 0, showDrew = false, showT = 0;
function openHome(){
  if (mode !== 'board' || net || rankBusy()) return; if (!home){ home = true; toHome = false; clearTimeout(botT); botN++; closePromo(); if (S.turn !== HUMAN) busy = false; hideOv(); select(-1); hover(-1); drag = null; document.body.classList.add('home'); friendRooms(); openShow(); music.check(); } paintMenu(); $('hmGo').focus({preventScroll:true});
}
const undim = () => document.body.classList.remove('dim', 'loading');   // loading: the line in big letters, only when the page opens
function closeHome(){ home = false; $('chs').hidden = true; undim(); document.body.classList.remove('home'); dropShow(); redraw(); music.check(); }
function playChess(fresh){   // from the main screen to the board: the game that is waiting, or a new one
  const bs = !ply && !over && savedBot(); closeHome(); toHome = false; if (fresh || over) newGame(); else if (bs) resumeBot(bs); else if (!ply) newGame(); else if (S.turn !== HUMAN) botSoon(); refreshStatus();
}
function chessNow(){ const bs = savedBot(), n = over ? 0 : ply || (bs ? +bs.ply || 1 : 0), m = Math.ceil(n / 2); return n ? 'Your game is waiting, ' + m + (m === 1 ? ' move' : ' moves') + ' in.' : ''; }
function savedBot(){ const bs = lsRead(BOTSAVE, null); return bs && bs.S && Array.isArray(bs.S.b) && bs.S.b.length === 64 ? bs : null; }
function within(fn){ const was = [A, duel, T]; [A, duel, T] = [show.A, show.duel, show.T]; inside = true; try { return fn(); } finally { show.A = A; show.T = T; [A, duel, T] = was; inside = false; } }
function openShow(){
  clearTimeout(showT); if (!home || show || NO_MOUSE || cfg.home === 'board') return undim(); document.body.classList.add('dim');
  if (!setReady || document.hidden || !setP.hidden) return void (showT = setTimeout(openShow, 200));   // the pieces are still on their way
  const list = Object.keys(EXTRA).filter(k => k !== 'station' || (MODELS.env.plate && MODELS.env.wall)); show = {A:null, T:0, duel:{mode:battle, w:'own', over:false}, q:1, still:cfg.home === 'still' || cfg.motion === 'off' || calm.matches, warm:false};
  try { within(() => { A = makeArena(Math.random, false, list[Math.floor(Math.random() * list.length)]); A.nav = A.nav || makeNav(A); battleStart(); if (show.still) for (let i = 0; i < 130; i++) stepShow(1 / 30); }); }
  catch (e){ console.error(e); dropShow(); return undim(); }
  showAt = showN = showMs = 0; showDrew = false; if (cam.view) cam.clearViewOffset(); resize(); requestAnimationFrame(() => requestAnimationFrame(undim));
}
function dropShow(){ clearTimeout(showT); if (!show) return; within(() => { if (A){ clearField(true); dropArena(); } }); show = null; resize(); }
function redress(){ if (show && (cfg.home === 'board' || (cfg.home === 'still') !== show.still)) dropShow(); if (show) resize(); else openShow(); paintMenu(); }   // something was changed in the settings
function stepShow(dt){ T += dt; battleStep(dt); stepFx(dt); stepGadgets(dt); for (let i = A.boxes.length - 1; i >= 0; i--) if (A.boxes[i].exp && T > A.boxes[i].exp){ A.sc.remove(A.boxes[i].mesh); A.boxes.splice(i, 1); } }
function drawShow(now, raw){
  if (showDrew) tuneShow(raw); showDrew = false; if (show.still ? stale <= 0 : now - showAt < SHOW_MS) return;   // 30 pictures a second is plenty here
  const dt = Math.min(.05, (now - showAt) / 1000); showAt = now; stale = Math.max(0, stale - 1); within(() => { if (!show.still) stepShow(dt); renderer.render(A.sc, cam); }); showDrew = !show.still;
}
function tuneShow(ms){   // a computer that can't keep up first gets a softer picture, then one that stands still
  if (ms > 400) return; showMs += ms; if (++showN < 30) return; const avg = showMs / showN; showN = showMs = 0; if (!show.warm) return void (show.warm = true);
  if (avg < 38) return; if (show.q > .55 && cfg.gfx !== 'sharp'){ show.q = show.q > .8 ? .75 : .5; resize(); } else show.still = true;
}

/* ---------- next to the settings: a small arena that shows what you are changing ----------
   Only while no fight is on: otherwise that fight is behind the settings already. It works like the fight behind the main screen: an arena, a duel and a player of its own,
   which take the places of the real ones in inDemo() and nowhere else. Until you touch it, it aims and shoots by itself, without a sound. Drag to look around, click to shoot. */
const DEMO = {cross:1, aim:1, hud:1, duel:1}, HANDS_OFF = 5; let demo = null, demoT = 0;   // DEMO: the pages of settings.js that have one. HANDS_OFF: seconds without you before it goes on by itself
function inDemo(fn, loudly){
  const was = [A, duel, T, player, bot, targets, mode, paused, gunMesh, flash, kick, hurtT, hitT, firing, inside], d = demo;
  [A, duel, T, player, bot, targets, mode, paused, gunMesh, flash, kick, hurtT, hitT, firing] = d.s; inside = !loudly;
  try { return fn(d); } finally { d.s = [A, duel, T, player, bot, targets, mode, paused, gunMesh, flash, kick, hurtT, hitT, firing]; [A, duel, T, player, bot, targets, mode, paused, gunMesh, flash, kick, hurtT, hitT, firing, inside] = was; }
}
function tab(id){ if (DEMO[id] && !setP.hidden && mode === 'board' && innerWidth > 1000 && !NO_MOUSE) openDemo(); else dropDemo(); }
function openDemo(){
  clearTimeout(demoT); if (demo || setP.hidden || mode !== 'board') return; if (!setReady) return void (demoT = setTimeout(openDemo, 200)); dropShow();
  climb.p = climb.y = shook.v = swing.x = swing.y = swing.drop = 0; demo = {s:[null, {range:true, t:0, over:false, shots:0, hits:0, heads:0, kills:0}, 0, null, null, [], 'duel', false, null, null, 0, 0, 0, false], you:0, burst:1, walk:0, drag:false};
  try { inDemo(() => {
    A = makeArena(seeded(7), true, cfg.arena === 'any' ? 'station' : cfg.arena); player = mkFighter(HUMAN === 'w' ? 'N' : 'n', true, 0, 7, 0); mountGun(); ammoWas = null; $('abN').textContent = ABN[player.st.ab] + abKeys(); $('pName').textContent = 'You \u00b7 ' + NAMES[player.t];
    targets = [...'pq'].map((t, i) => { const f = mkFighter(HUMAN === 'w' ? t : t.toUpperCase(), false, 0, 0, Math.PI); f.strafe = i ? 0 : 1.5; f.hp = f.max = 70; f.pos.set(i ? 2.6 : -1.5, 0, i ? -3 : -.5); f.dir = 1; return f; });
  }); } catch (e){ console.error(e); demo = null; return; }
  coolAim(); $('duel').classList.add('range', 'demo'); $('duel').hidden = false; resize();
}
function dropDemo(){
  clearTimeout(demoT); if (!demo) return; clearMarks(); inDemo(() => { cam.remove(gunMesh); A.sc.remove(cam); tracers.forEach(t => { A.sc.remove(t.l); t.l.geometry.dispose(); }); sparks.forEach(q => A.sc.remove(q.m)); tracers.length = sparks.length = 0; clearPops(); dropArena(); });
  demo = null; ammoWas = null; $('duel').classList.remove('range', 'demo'); $('duel').hidden = true; $('hurt').style.opacity = 0; resize(); redraw();
}
function demoSet(ch){   // something was changed
  if (ch('arena')){ dropDemo(); return openDemo(); } if (ch('shake') && cfg.shake) shook.v = .9; if (ch('marks', 'xr', 'xe') || ch('sway')) demo.burst = 0; redraw();
}
function drawDemo(dt){
  inDemo(d => {
    T += dt; d.you -= dt; const free = d.you > 0, f = player, was = f.pos.x;
    if (!free){   // it follows the one that walks, a little behind, and shoots now and then
      const t = targets.find(q => !q.down) || targets[0], a = Math.atan2(f.pos.x - t.pos.x, f.pos.z - t.pos.z), k = 1 - Math.exp(-3.2 * dt); f.yaw += (((a - f.yaw + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI) * k + Math.sin(T * 1.9) * .1 * dt; f.pitch += (Math.atan2(t.pos.y + t.h * .5 - 1.6, 7) - f.pitch) * k;
      f.pos.x = Math.sin(T * .55) * 1.6; swing.x = clamp(swing.x - Math.cos(T * .55) * .0006, -.05, .05); d.burst -= dt; if (d.burst < -.75) d.burst = 1.7; firing = d.burst < 0;
    } else firing = d.drag && d.shoot;
    d.walk += ((Math.abs(f.pos.x - was) / Math.max(dt, .001) > .3 ? .8 : 0) - d.walk) * Math.min(1, dt * 6); swing.bob += dt * 8 * d.walk; phys(f, dt, V3(), false); if (firing) fire(f); eyes(f, dt);
    for (const q of targets) if (q.down){ q.down -= dt; if (q.down <= 0){ q.down = 0; q.hp = q.max; q.mesh.visible = true; } } else { if (q.strafe){ q.pos.x += q.dir * q.strafe * dt; if (Math.abs(q.pos.x) > 3.2) q.dir = -Math.sign(q.pos.x); } q.mesh.position.copy(q.pos); q.mesh.rotation.y = Math.atan2(q.pos.x - f.pos.x, q.pos.z - f.pos.z); }
    stepFx(dt); stepMarks(dt); kick = Math.max(0, kick - dt * 8 / Math.max(1, f.st.back)); flash.visible = kick > .7; hitT = Math.max(0, hitT - dt); holdGun(dt, d.walk); paintHud(dt); renderer.render(A.sc, cam);
  }, demo.you > 0);
}
canvas.addEventListener('pointerdown', e => { if (!demo) return; e.preventDefault(); drag = null; demo.you = HANDS_OFF; demo.drag = demo.shoot = true; demo.s[13] = true; canvas.setPointerCapture(e.pointerId); });
addEventListener('pointermove', e => { if (!demo || !demo.drag) return; demo.you = HANDS_OFF; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) demo.shoot = false; const f = demo.s[3], k = LOOK * cfg.sens; f.yaw -= e.movementX * k; f.pitch = clamp(f.pitch - e.movementY * k * (cfg.invert ? -1 : 1), -1.2, 1.2); });
addEventListener('pointerup', () => { if (demo && demo.drag){ demo.drag = false; demo.you = HANDS_OFF; } });

/* ---------- paint jobs: unlocked by the level on the main site ---------- */
const paintP = $('paint'), LVKEY = 'chessfile.fpslevel'; let paintBack = null;
let rank = (() => { const o = lsRead(LVKEY, {}); return o.u && o.u === myName().toLowerCase() ? {level:+o.level || 1, xp:+o.xp || 0, seen:+o.seen || 1, u:o.u} : {level:1, xp:0, seen:1, u:''}; })();   // the last known level, so paint works before the server answers
const level = () => rank.level;
const xpFor = n => 50 * n * (n - 1);   // the same as xpForLevel in accounts/progress.js
async function rankLoad(){   // your level. What a new one opened in the Locker gets a small message
  const u = myName().toLowerCase(); if (!u) return;
  try { const r = await api('/api/progress'); if (!(r.level > 0)) return; const was = rank.u === u ? rank.level : 0; rank = {level:+r.level, xp:+r.xp || 0, seen:rank.u === u ? rank.seen : 1, u}; lsWrite(LVKEY, rank); if (was && rank.level > was){ const l = goods().filter(o => o.lv > was && o.lv <= rank.level); toast('Level ' + rank.level + '.' + (l.length ? ' New in the Locker: ' + l.map(o => o.say).join(', ') + '.' : '')); } }
  catch (e){ if (e.status === 401){ rank = {level:1, xp:0, seen:1, u:''}; lsWrite(LVKEY, null); } }
  paintNew(); if (!paintP.hidden) openRoom(true);
}
function paintNew(){ const n = goods().filter(o => o.lv > rank.seen && o.lv <= rank.level).length; $('paintBtn').textContent = 'Locker' + (n ? ' (' + n + ' new)' : ''); }
function tellLook(){ if (net && net.v >= 13 && net.c){ net.send({t:'paint', p:myLook()}); sendPics(net.c, m => net.send(m)); } }   // your guns look different now
function openPaint(t = 'guns'){ if (mode !== 'board') return; paintBack = document.activeElement === document.body ? $('paintBtn') : document.activeElement; paintP.hidden = false; openRoom(); openTab(t); if (rank.level !== rank.seen){ rank.seen = rank.level; if (rank.u) lsWrite(LVKEY, rank); paintNew(); } $('paintNo').focus({preventScroll:true}); paintP.scrollTop = paintP.firstElementChild.scrollTop = 0; rankLoad(); }
function closePaint(){ paintP.hidden = true; closeRoom(); if (!soloP.hidden) paintSolo(); if (paintBack && paintBack.isConnected) paintBack.focus(); }
$('paintBtn').onclick = () => openPaint(); lockerReady(); $('paintNo').onclick = closePaint;
paintSet(); paintNew(); rankLoad();

/* ---------- overlay ---------- */
function showOv(t, p, b, cb, alt){ $('ovB').disabled = false; $('ovA').hidden = $('ovC').hidden = $('ovG').hidden = $('ovD').hidden = $('ovK').hidden = $('ovTb').hidden = $('ovR').hidden = true; $('ov').classList.remove('versus', 'wide'); $('ovN').hidden = !alt; if (alt){ $('ovN').textContent = alt.text; $('ovN').onclick = alt.fn; } $('ovT').textContent = t; $('ovP').textContent = p; $('ovB').textContent = b; $('ovB').onclick = cb; $('ovX').hidden = !(duel && (duel.range || duel.solo || duel.friend || duel.mode)); $('ovX').textContent = duel && duel.mode ? duel.mode.leaveText : duel && duel.friend ? duel.rk ? 'Leave match' : 'Leave duel' : duel && duel.solo ? 'Main screen' : 'Leave practice'; $('ovS').hidden = (over && $('ovX').hidden) || mode === 'result'; $('ovMore').hidden = !A || mode === 'result'; $('ov').hidden = false; if (chatting()){} else if (setP.hidden) $('ovB').focus(); else setBack = $('ovB'); }
function hideOv(){ $('ov').hidden = true; started = true; }

/* ---------- main loop ---------- */
let last = performance.now(), tuneN = 0, tuneMs = 0, bN = 0, bMs = 0, drew = false, roomAt = 0;
function tuneBoard(ms){   // the same for the board: first a softer picture, then a fire that stands still
  if (cfg.gfx !== 'auto' && cfg.motion !== 'auto' || ms > 400) return;
  bMs += ms; if (++bN < 40) return; const avg = bMs / bN; bN = bMs = 0;
  if (avg < 42) return; if (cfg.gfx === 'auto' && slowB > .75){ slowB = .75; resize(); } else if (cfg.motion === 'auto') still = true;
}
function tune(ms){   // on Auto, a computer that can't keep up gets a slightly softer picture instead of a slide show
  if (cfg.gfx !== 'auto' || slow <= SLOW_MIN || ms > 250) return;   // a single long pause is not a slow computer
  tuneMs += ms; if (++tuneN < 45) return;
  const avg = tuneMs / tuneN; tuneN = tuneMs = 0;
  if (avg > SLOW_MS && duel.warm){ slow = Math.max(SLOW_MIN, slow - (avg > 45 ? .25 : .12)); resize(); }
  duel.warm = true;   // the first second of a duel is always slower
}
setInterval(() => {   // a free-for-all goes on when this tab is hidden, because the others are still in it
  if (!document.hidden || mode !== 'duel' || !goesOn()) return;
  const now = performance.now(); let left = Math.min(1.2, (now - last) / 1000); last = now; while (left > 0 && duel && mode === 'duel'){ duelUpdate(Math.min(.05, left)); left -= .05; }
}, 100);
function loop(now){
  const raw = now - last, dt = Math.min(.05, raw / 1000); last = now; countFrame(now, raw);
  stepScope(dt); const fov = finishing() ? finisherFov() : demo ? cfg.fov : A ? MOD.fov || lens(cfg.fov) : BOARD_FOV; if (cam.fov !== fov){ cam.fov = fov; cam.updateProjectionMatrix(); redraw(); }
  if (mode === 'board' && demo) drawDemo(dt);
  else if (mode === 'board' && show && setP.hidden) drawShow(now, raw);
  else if (mode === 'board'){
    if (tweens.length){ stepTweens(dt); reshade(); }
    if (point){ hover(squareAt(point.x, point.y)); point = null; }
    if (drew) tuneBoard(raw); drew = false;
    if (easeEye(dt) || eye.sway > 0) redraw();
    if (moving() && now - roomAt > 31){ roomAt = now; room.step(now / 1000); stale = Math.max(stale, 1); }   // 30 pictures a second is plenty for a fire
    if (stale > 0){ stale--; drew = true; camBoard(); renderer.render(bScene, cam); }
  } else if (A){
    if (finishing()) stepFinisher(Math.min(.12, raw / 1000));
    else if (kc) camStep(Math.min(.25, raw / 1000));   // real time, so three seconds stay three seconds on a slow computer
    else if (mode !== 'intro'){ duelUpdate(dt); if ((mode === 'duel' && (!paused || goesOn())) || debris.size || popping() || tracers.length || sparks.length || gadgetsBusy() || throwsBusy() || nums.length || kick > 0 || (duel.over && !duel.dice && (duel.fallT = (duel.fallT || 0) + dt) < 1.2)) redraw(); }
    if (mode === 'duel' && !paused) tune(raw);
    if (!calm.matches) paintClock(now / 1000);
    if (stale > 0){ stale--; renderer.render(A.sc, cam); }
  }
  requestAnimationFrame(loop);
}
export { S, makePiece, ply, over, home, setP, pauseDuel, peek, flagFall, moveArena, dress, ownLook, lvOf, fire, spotOf, shownNoise, noisy, habit, WHO, kept, keeperNow, mkGun, arm, renderer, $, V3, clamp, NAMES, GLYPH, ABN, BOTS, EXTRA, STATS, ARMS, gunNo, gunOf, myGun, anyGun, pickGun, gunRow, body, rivals, strike, mark as markHit, shook, gunMesh, announcer, NETV, NO_MOUSE, A, T, climb, player, duel, mode, paused, cfg, cam, sfx, debris, HUMAN, DUEL_H, PH, MAT, CODE_CHARS, seeded, pickTheme, mkFighter, reload, useAbility, phys, resolve, botThink, remoteUpdate, playerUpdate, hurt, ouch, spark, tracer, breakUp, ear, sees, mid, cast,
  enterMode, become, modeOver, leaveMode, setBoss, lockPointer, showOv, hideOv, redraw, lsRead, lsWrite, openOnline, openSolo, startSolo, startRange, playChess, chessNow, pieceRow, markPick, loadout, howTo, setCfg, level, xpFor, rank, rankLoad, tellLook, myName, cleanName, isPiece, api, roomLink, joinRoom, fr, frLoad, presence, status, net, openHome as openModes, chunks, PGEO, GEO, keyName, FAR, letGo, K, calm, gunModel, myFinisher, clearField, leftovers, openPaint, closePaint, showOnly, bot, RK };
setScene(); resize(); sync(); loadSet(cfg.set); refreshStatus(); requestAnimationFrame(loop);
if (NO_MOUSE){ document.body.classList.add('noMouse'); $('hint').textContent = 'Tap a piece, then a square. Drag to turn the board.'; }

{
  const ps = new URLSearchParams(location.search), q = ps.get('room'), who = ps.get('invite'), sv = lsRead(SAVE, null);
  openHome();   // links and invites open on top of it and go straight on
  if (sv && sv.gid && sv.S && myName() && Date.now() - sv.t < 36000 && (!q || q.toUpperCase() === sv.code)) { undim(); resumeSaved(sv); }   // the page was reloaded during a game
  else if (comeBack(q)) undim();   // out of a group match, see takeover.js
  else if (q){ undim(); hideOv(); nv.hidden = false; $('nvCode').value = q; joinRoom(q); }
  else if (who){ undim(); hideOv(); nv.hidden = false; createRoom(who); }   // sent from the Friends list on the main site
  else if (thaw()) undim(); else flushLeft();
  frLoad();
}
