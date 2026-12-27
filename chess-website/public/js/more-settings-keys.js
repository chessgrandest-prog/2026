// The extra settings: their names, normal values and allowed values. Read before the main script, which copies them into S.
// To add one: a line here, and its row (and what it does) in js/more-settings.js.
window.MORE_SETTINGS = (() => {
  const KEYS = {   // key: [normal value, allowed values]. true or false means a switch
    askMove:[false], askLeave:[true], botPause:[true], botTalk:[true], askResign:[true], crowd:[true], autoFlip:[false], hideFor:['off', ['off', 'theirs', 'all']],
    puzNext:['0', ['0', '1', '2', '4']], puzRating:[true], raceBest:[true], budget:[false],
    showCaps:[true], showOpening:[true], showRatings:[true], showType:[true], showTips:[true], evalBar:[true], engArrows:[true], revMarks:[true],
    clockSize:['normal', ['normal', 'large', 'huge']], tenths:['10', ['0', '10', '30', 'all']], lowTime:['10', ['0', '10', '20', '30']],
    fxMate:['off', ['off', 'random', 'boom', 'pieces', 'bolt', 'hole', 'ufo', 'meteor', 'burn', 'ice', 'fall', 'works', 'shatter', 'zoom', 'shake']], fxCapKind:['sparks', ['sparks', 'broken', 'smoke', 'coins']], fxPromo:[false], fxBlunder:[false], fxSnd:[true],
    side:['right', ['right', 'left']], startPage:['home', ['home', 'play', 'puzzles', 'train', 'analysis']], calm:[false], pageFade:[true], menuBar:[true], uiSize:['fit', ['fit', '80', '90', '100', '110']], homeStrip:[true], streak:[true], weekPlan:[true],
    sndMove:[true], sndCheck:[true], sndEnd:[true], sndPuz:[true], buzz:[false]
  };
  const defaults = {};
  for (const k in KEYS) defaults[k] = KEYS[k][0];
  return { defaults, clean(v) {   // only what is known and allowed
    const o = {};
    for (const k in KEYS) if (KEYS[k][1] ? KEYS[k][1].includes(v[k]) : typeof v[k] === 'boolean') o[k] = v[k];
    return o;
  } };
})();
