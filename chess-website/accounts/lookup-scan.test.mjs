// Tests for the maths behind Player lookup (public/js/lookup-scan.js).
// Run from the chess-website folder:  node --test accounts/lookup-scan.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
vm.runInThisContext(readFileSync(new URL('../public/js/lookup-scan.js', import.meta.url), 'utf8'));
const S = globalThis.LookupScan;
const game = (moves, more = {}) => ({ color: 'w', res: 'w', mine: 1500, theirs: 1500, opp: 'X', speed: 'blitz', t: 1e12, opening: 'Italian Game', end: '', pgn: '[Event "x"]\n\n' + moves, ...more });
const board = moves => { let out = ''; const san = S.read(moves).san; assert.equal(S.walk(san, b => { out = b.join(''); }), san.length); return out.match(/.{8}/g).join('/'); };
function dice(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

test('reads moves, clocks and evaluations, and skips side lines and marks', () => {
  const r = S.read('[White "a"]\n\n1. e4! {[%eval 0.3] [%clk 0:02:59]} (1. d4 d5) 1... e5 $1 {[%eval #-3] [%clk 0:02:58.5]} 2. Nf3?! 1-0');
  assert.deepEqual(r.san, ['e4', 'e5', 'Nf3']); assert.deepEqual(r.clk, [179, 178.5]); assert.deepEqual(r.ev, [30, -10000]);
});
test('plays special moves on its board', () => {
  assert.equal(board('1. e4 a6 2. e5 d5 3. exd6 a5 4. Nf3 a4 5. Be2 a3 6. O-O'), 'rnbqkbnr/.pp.pppp/...P..../......../......../p....N../PPPPBPPP/RNBQ.RK.');
  assert.equal(board('1. a4 b5 2. axb5 a6 3. bxa6 Bb7 4. a7 Bc6 5. axb8=N Bb7 6. Nxd7'), 'r..qkbnr/.bpNpppp/......../......../......../......../.PPPPPPP/RNBQKBNR');
});
test('when two pieces could move, the pinned one stays', () => {
  // the knight on c3 is pinned by the bishop on b4, so Ne2 is the one from g1
  assert.equal(board('1. d4 e6 2. Nc3 Bb4 3. e4 a6 4. Ne2').split('/')[7], 'R.BQKB.R');
});
test('knows a lasting lead, a back rank mate and who castled', () => {
  const f = S.facts(game('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3#', { res: 'l' }));
  assert.equal(f.mate, 'N'); assert.equal(f.corridor, false); assert.equal(f.castle, null); assert.equal(f.moves, 7);
  const g = S.facts(game('1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5 4. Nf3 Nc6 5. Be2 Bd7 6. O-O O-O-O'));
  assert.equal(g.castle, 'K'); assert.equal(g.theirCastle, 'Q'); assert.equal(g.lead, 0);
});
test('only counts real back rank mates', () => {
  const end = m => S.facts(game(m, { color: 'b', res: 'l' }));
  // Black castles, the back rank empties and a rook lands on e8 while f7, g7 and h7 are still Black's own pawns
  const real = end('1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nxe4 4. Qe2 Nf6 5. Nc6+ Be7 6. Nxd8 O-O 7. Nxb7 Bxb7 8. Qxe7 Nc6 9. Qe3 Rae8 10. Qxe8 Nxe8 11. Be2 h5 12. O-O h4 13. Re1 Nd6 14. Bf1 Rb8 15. Re8+ Rxe8 16. h3 Nb5 17. a4 Nbd4 18. Ra3 a5 19. Re3 Kh8 20. Rxe8#');
  assert.equal(real.moves, 20);
  const beside = S.facts(game('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#', { color: 'b', res: 'l' }));
  assert.equal(beside.mate, 'Q'); assert.equal(beside.corridor, false);
  assert.equal(real.corridor, true);
});
test('a handful of bad games is not proof', () => {
  const list = [...Array(14)].map((_, i) => game('1. e4 Nc6', { res: i < 2 ? 'w' : 'l' })), rest = [...Array(200)].map((_, i) => game('1. d4 d5', { res: i % 2 ? 'w' : 'l' }));
  assert.ok(Math.abs(S.compare(list, rest).z) < 3);
});
test('does not report luck: 200 made-up players without any pattern', () => {
  const rnd = dice(7), OP = ['A', 'B', 'C', 'D']; let wrong = 0;
  for (let p = 0; p < 200; p++) {
    const list = Array.from({ length: 200 }, (_, i) => game('1. ' + (rnd() < .5 ? 'e4' : 'd4') + ' e5', { color: rnd() < .5 ? 'w' : 'b', res: rnd() < .47 ? 'w' : rnd() < .1 ? 'd' : 'l', opening: OP[Math.floor(rnd() * 4)], theirs: 1400 + Math.floor(rnd() * 200), t: 1e12 + i * 9e5 }));
    S.sessions(list); wrong += S.findings(list).length;
  }
  assert.ok(wrong < 50, wrong + ' false findings');
});
test('reports a real weakness with the right numbers, and says you or they', () => {
  const rnd = dice(3), list = Array.from({ length: 300 }, (_, i) => { const bad = i % 5 === 0; return game('1. e4 c5', { color: 'b', opening: bad ? 'Sicilian Defense' : 'French Defense', res: rnd() < (bad ? .15 : .55) ? 'w' : 'l', t: 1e12 + i * 864e5 }); });
  S.sessions(list);
  const f = S.findings(list).find(x => x.opening === 'Sicilian Defense'), t = S.tally(list.filter(g => g.opening === 'Sicilian Defense'));
  assert.ok(f && !f.good); assert.equal(f.n, 60); assert.match(f.text, new RegExp('^They score ' + Math.round(100 * t.score) + '% in the Sicilian Defense as Black'));
  assert.match(S.findings(list, { you: true })[0].text, /^You score/);
});
test('strong opponents are not mistaken for a weakness', () => {
  // loses more in the French, but only because those opponents are 300 points stronger
  const rnd = dice(11), list = Array.from({ length: 400 }, (_, i) => { const hard = i % 2 === 0; return game('1. e4 e6', { color: 'b', opening: hard ? 'French Defense' : 'Pirc Defense', theirs: hard ? 1800 : 1500, res: rnd() < (hard ? .151 : .5) ? 'w' : 'l', t: 1e12 + i * 864e5 }); });
  S.sessions(list); assert.equal(S.findings(list).filter(f => f.area === 'opening').length, 0);
});
