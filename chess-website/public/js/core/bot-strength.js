// ===== computer strength: a custom Elo slider and an adaptive level =====
const BOT_KEY = 'chessfile.bot';
const bot = Object.assign({custom:1500, adaptive:{elo:1100, games:0}}, lsGet(BOT_KEY, {}));
bot.custom = Math.max(400, Math.min(3200, Math.round((+bot.custom || 1500) / 50) * 50));
if (!bot.adaptive || typeof bot.adaptive !== 'object') bot.adaptive = {elo:1100, games:0};
bot.adaptive.elo = Math.max(400, Math.min(3000, +bot.adaptive.elo || 1100));
bot.adaptive.games = Math.max(0, +bot.adaptive.games || 0);
const saveBot = () => lsSet(BOT_KEY, bot);
function eloBuiltin(elo){   // below Stockfish's range the built-in engine plays, made weaker the lower the Elo
  const e = Math.max(400, Math.min(1500, elo));
  const noise = Math.round(160 - (e - 400) * (145 / 1100));
  return e < 650 ? {depth:1, q:0, noise} : e < 1000 ? {depth:2, q:1, noise} : {depth:3, q:3, noise};
}
function eloSpec(elo){
  if (elo >= 1320) return {sf:{elo: elo >= 3190 ? 0 : elo, ms: Math.round(300 + Math.min(1, (elo - 1320) / 1870) * 1200)}, lv: elo < 1800 ? LEVELS[1] : LEVELS[2]};
  return {sf:null, lv:eloBuiltin(elo)};
}
function botSpec(){
  const v = +levelSel.value;
  if (v === 0) return {sf:null, lv:LEVELS[0]};
  if (v >= 1 && v <= 4) return {sf:SF_LEVELS[v], lv:LEVELS[v]};
  return eloSpec(v === 5 ? bot.custom : adaptNow());
}
function updateBotUI(){
  $('eloRange').value = bot.custom;
  $('eloVal').textContent = bot.custom;
  levelSel.options[5].textContent = 'Custom (' + bot.custom + ')';
  levelSel.options[6].textContent = 'Adaptive (~' + bot.adaptive.elo + ')';
  $('adaptText').textContent = 'Adjusts to your results and to how each game is going. Base about ' + bot.adaptive.elo + ' Elo after ' + bot.adaptive.games + ' game' + (bot.adaptive.games === 1 ? '' : 's') + (adaptOffset ? '; playing at about ' + adaptNow() + ' right now' : '') + '.';
  $('setupSum').textContent = setupSummary();
}
function botAfterGame(){
  if (mode !== 'cpu' || levelSel.value !== '6' || $('cpuKind').value !== 'sf' || log.length < 10) return;
  const res = resultTag();
  if (res === '*') return;
  const score = res === '1/2-1/2' ? .5 : ((res === '1-0') === (human === 'w') ? 1 : 0);
  const a = bot.adaptive, k = Math.max(50, 160 - a.games * 12);
  const avgOff = adaptLog.length ? adaptLog.reduce((x, y) => x + y, 0) / adaptLog.length : 0;   // how far it had to move during the game
  a.elo = Math.max(400, Math.min(3000, Math.round((a.elo + .4 * avgOff + k * (score - .5)) / 10) * 10));
  a.games++; saveBot(); updateBotUI();
  toast('The adaptive bot is now at about ' + a.elo + '.', {ms:4000});
}
$('eloRange').addEventListener('input', e => { bot.custom = +e.target.value; saveBot(); updateBotUI(); });
$('adaptReset').onclick = () => confirmDialog({title:'Reset the adaptive bot?', text:'It goes back to its starting strength and forgets how you have played.', ok:'Reset', danger:true})
  .then(ok => { if (ok){ bot.adaptive = {elo:1100, games:0}; saveBot(); updateBotUI(); } });
updateBotUI();

