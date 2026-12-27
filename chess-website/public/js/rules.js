// "Learn the rules" (#rules): fifteen tiny lessons for somebody who has never touched a chess piece. The board is js/lesson-board.js.
// To add a lesson: an entry in LESSONS. Its steps:
//   { say, fen, stars: [squares], par }              walk the only white piece over all the stars. par: the fewest moves that can do it
//   { say, fen, best: [moves] or a test(state, move, after), no, reply, then }    find a move. no: what to say about a wrong one. then: what to say about the right one
//   { say, fen, tap: [squares], no, any }            press these squares. any: one of them is enough
//   { say, fen, read: true, arrows, button }         only words
(() => {
  'use strict';
  const { el, button, many, meter, page, show } = window.blPuzzlePage, R = window.blRules;
  const P = page('pgRules', 'Learn the rules', 'Fifteen tiny lessons, a minute or two each. No homework, no judgment. Some judgment.', 'Back to Train', 'train'), back = P.head.querySelector('.pgBack');
  const mates = (st, m, n) => R.check(n) && !R.legal(n).length, stuck = n => !R.check(n) && !R.legal(n).length;
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const LESSONS = [
    { id: 'board', name: 'The board', about: '64 squares, and every one has a name.', art: [['e4', 1, 1], ['#', 2, 2]], steps: [
      { say: 'Every square has a name: a letter for the column, then a number for the row. Find e4: column e, row 4. Press it.', fen: '8/8/8/8/8/8/8/8 w - - 0 1', tap: ['e4'], no: 'That is {sq}. Letters run along the bottom, numbers up the side.' },
      { say: 'Good. Now b7.', fen: '8/8/8/8/8/8/8/8 w - - 0 1', tap: ['b7'], no: 'That is {sq}. Go to column b first, then climb to row 7.' },
      { say: 'Columns are called files and rows are called ranks. Press any square on the d-file.', fen: '8/8/8/8/8/8/8/8 w - - 0 1', tap: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'], any: true, no: '{sq} is on another file. The d-file is the whole column above the letter d.' },
      { say: 'This is how every game starts. The queen stands on a square of her own color, and white always moves first. Where is the white queen?', fen: START, tap: ['d1'], no: 'Not her. The queen wears the crown with the points, and she stands beside the king.' }] },
    { id: 'rook', name: 'The rook', about: 'Straight lines. Subtle as a truck.', art: [['R', 0, 3, 0, 0]], steps: [
      { say: 'The rook moves in straight lines, as far as it likes. Collect the stars. You can drag, or press the rook and then a square.', fen: '8/8/8/8/8/8/8/R7 w - - 0 1', stars: ['a7', 'f7'], par: 2 },
      { say: 'It can\u2019t jump over anything, not even its friends. Go around.', fen: '8/8/8/8/P7/8/8/R7 w - - 0 1', stars: ['a6'], par: 3 },
      { say: 'To capture, land on an enemy piece. It leaves the board and you take its place. Capture the knight.', fen: '8/8/3n4/8/8/8/8/3R4 w - - 0 1', best: ['Rxd6'], no: 'The rook can reach the knight in one straight line.', then: 'Gone. No funeral.' }] },
    { id: 'bishop', name: 'The bishop', about: 'Diagonals only, one color for life.', art: [['B', 0, 3, 3, 0]], steps: [
      { say: 'The bishop moves diagonally, as far as it likes. Collect the stars.', fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', stars: ['g5', 'd8'], par: 2 },
      { say: 'A bishop never leaves the color it was born on. Press the pawn that this bishop can never capture.', fen: '8/6p1/1p6/7p/3B4/8/8/8 w - - 0 1', tap: ['h5'], no: 'Not {sq}. The bishop stands on a dark square, so look for a pawn on a light one.', then: 'Right. That is why you get two bishops, one for each color.' },
      { say: 'Two stars, one bishop, two moves.', fen: '8/8/8/8/8/8/8/5B2 w - - 0 1', stars: ['b5', 'e8'], par: 2 }] },
    { id: 'queen', name: 'The queen', about: 'Rook and bishop in one body.', art: [['Q', 0, 3, 3, 0], ['#', 3, 0, 3, 0, 'eaten']], steps: [
      { say: 'The queen moves like a rook or like a bishop, whichever suits her. She is your strongest piece. Collect the stars.', fen: '8/8/8/8/8/8/8/3Q4 w - - 0 1', stars: ['h5', 'e8', 'a4'], par: 3 },
      { say: 'Strong is not the same as immortal. Capture the piece that nobody protects.', fen: '8/8/2p3b1/1n6/8/8/8/1Q6 w - - 0 1', best: ['Qxg6'], no: 'The pawn on c6 protects the knight. A queen for a knight is how people lose games.', then: 'A free bishop. She will be insufferable about it.' }] },
    { id: 'king', name: 'The king', about: 'One step at a time. Lose him, lose everything.', art: [['K', 1, 2, 2, 1]], steps: [
      { say: 'The king moves one step in any direction. Slow, and the whole game is about him. Collect the stars.', fen: '8/8/8/8/8/8/4K3/8 w - - 0 1', stars: ['e3', 'f4', 'g4'], par: 3 },
      { say: 'The king may never step onto a square that is attacked. This rook guards its whole file and rank. Press every square where the king may go.', fen: '3r4/8/8/8/4K3/8/8/8 w - - 0 1', tap: ['e3', 'e5', 'f3', 'f4', 'f5'], no: 'Not {sq}. It has to be one step away, and off the d-file.' },
      { say: 'He may capture too, if nobody guards the piece. One of these two is a trap. Take the other one.', fen: '8/8/8/2p5/3n1r2/4K3/8/8 w - - 0 1', best: ['Kxf4'], no: 'The pawn on c5 protects the knight. A king can\u2019t walk into that.', then: 'Good. The knight had a bodyguard, the rook did not.' }] },
    { id: 'knight', name: 'The knight', about: 'Moves in an L and jumps over people.', art: [['N', 0, 3, 1, 1], ['p', 0, 2]], steps: [
      { say: 'The knight moves in an L: two squares one way, then one to the side. Collect the stars.', fen: '8/8/8/8/8/8/8/1N6 w - - 0 1', stars: ['c3', 'd5', 'f6'], par: 3 },
      { say: 'It is the only piece that jumps. Walls mean nothing to it.', fen: '8/8/8/8/8/PPP5/PPP5/1NR5 w - - 0 1', stars: ['e4'], par: 2 },
      { say: 'Knights attack in every direction at once, and people never see it coming. Capture the queen.', fen: '8/8/2p5/5q2/3N4/2r5/8/8 w - - 0 1', best: ['Nxf5'], no: 'Careful. The queen is on f5: two to the right, one up.', then: 'Nobody ever sees the knight coming.' }] },
    { id: 'pawn', name: 'The pawn', about: 'Small, brave, never goes back.', art: [['P', 1, 3, 1, 1]], steps: [
      { say: 'Pawns walk straight ahead, one square at a time. Only on its first move a pawn may take two. Move it two squares.', fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', best: ['e4'], no: 'That is allowed, but try the big step this time.' },
      { say: 'Pawns are odd: they walk straight but capture diagonally, one step forward. Capture something.', fen: '8/8/8/3n1b2/4P3/8/8/8 w - - 0 1', best: ['exd5', 'exf5'], no: 'That walks past them. Capture diagonally.', then: 'Knight or bishop, both are fine. Pawns are not picky.' },
      { say: 'Something right in front of a pawn stops it completely. Which pawn can still move? Move it.', fen: '8/8/8/8/1p3n2/1P3P2/6P1/8 w - - 0 1', best: ['g3', 'g4'], no: 'Try the pawn on g2.', then: 'Exactly. The other two are stuck.' },
      { say: 'A pawn that reaches the far end becomes any piece you like, except a king. Nearly everybody picks a queen. Promote it.', fen: '8/6P1/8/8/8/8/8/8 w - - 0 1', best: ['g8=Q'], no: '', then: 'And that is how a nobody becomes a queen. You may have two, or nine.' }] },
    { id: 'values', name: 'What pieces are worth', about: 'So you know what you just lost.', art: [['Q', 0, 1], ['9', 1, 1], ['P', 2, 1], ['1', 3, 1]], steps: [
      { say: 'A pawn is worth 1, a knight or a bishop 3, a rook 5 and the queen 9. Nobody counts at the end, but it tells you which trades are good.', fen: '8/8/8/8/8/8/8/QRBNP3 w - - 0 1', read: true, button: 'Got it' },
      { say: 'The knight can take a pawn, a bishop or a rook. Take the most valuable one.', fen: '8/8/2p1r3/1b6/3N4/8/8/8 w - - 0 1', best: ['Nxe6'], no: 'You could, but something bigger is standing there.', then: 'A rook for free. Merry Christmas.' },
      { say: 'Look at what protects a piece before you take it. If they take you back, count. Which capture wins something for nothing?', fen: '8/2p5/1p1p4/2n5/8/7b/8/2R4R w - - 0 1', best: ['Rxh3'], no: 'Pawns protect that knight. A rook for a knight is 5 for 3: a bad deal.', then: 'The bishop had no friends. Take the lonely ones.' }] },
    { id: 'check', name: 'Check', about: 'The king is under attack. Three ways out.', art: [['r', 0, 0], ['K', 0, 3, 1, 3]], steps: [
      { say: 'When a king is attacked, that is check, and you must deal with it at once. The first way out is to move the king.', fen: '4r1k1/8/8/8/8/8/3P1P2/3QK3 w - - 0 1', best: ['Kf1'], no: 'That blocks it, which works too. But this time, move the king out of the way.', then: 'Out of check. You may never leave your king standing in it, and you can\u2019t pass.' },
      { say: 'The second way: put something in between. Block the check.', fen: '4r1k1/8/8/8/8/8/3P1P2/3QKB2 w - - 0 1', best: ['Be2', 'Qe2'], no: 'That is not a block. Put a piece on the e-file between the rook and your king.', then: 'Blocked. Knights can\u2019t be blocked, because they jump.' },
      { say: 'The third way is the most satisfying: capture the attacker.', fen: '6k1/8/8/8/1b6/8/P1P3PP/1R2K3 w - - 0 1', best: ['Rxb4'], no: 'That gets you out of check, but you can do better. Take the bishop.', then: 'Check is over, and so is the bishop.' },
      { say: 'Now you. Give check to the black king.', fen: '6k1/5p1p/6p1/8/8/8/5PPP/3R2K1 w - - 0 1', best: (st, m, n) => R.check(n), no: 'The king isn\u2019t attacked after that. Look at the back row.', then: 'Check. The king has to do something about it now.' }] },
    { id: 'mate', name: 'Checkmate', about: 'Check with no way out. The whole point.', art: [['Q', 1, 3, 1, 1], ['k', 1, 0], ['#', 2, 2, 2, 2, 'show']], steps: [
      { say: 'If a king is in check and nothing helps, that is checkmate, and the game is over. Here his own pawns lock him in. Finish it.', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', best: mates, no: 'Not mate. Look at the row the king is stuck on.', then: 'Checkmate. This one is called the back rank mate, and it will happen to you too.' },
      { say: 'The queen can finish it alone if somebody protects her, because the king can\u2019t take her. Find mate in one move.', fen: '5rk1/5p1p/6pP/8/8/8/1Q3PP1/6K1 w - - 0 1', best: mates, no: 'Not mate. Your pawn on h6 protects one square right next to the king. Put the queen there.', then: 'Checkmate. The pawn did half the work and gets none of the credit.' },
      { say: 'Two rooks are a ladder. One holds the row, the other gives mate.', fen: '7k/R7/8/8/8/8/8/1R4K1 w - - 0 1', best: mates, no: 'One rook already guards the seventh row. Leave it there and use the other.', then: 'Checkmate. Two rooks can chase a lonely king like this across the whole board.' }] },
    { id: 'draw', name: 'Stalemate and draws', about: 'How to ruin a won game.', art: [['k', 0, 0], ['Q', 2, 1], ['\u00BD', 1.5, 2.4]], steps: [
      { say: 'Black isn\u2019t in check here, but has no legal move at all. That is stalemate, and it is a draw. Half a point for an army that doesn\u2019t exist any more.', fen: 'k7/2Q5/1K6/8/8/8/8/8 b - - 0 1', read: true, button: 'Ouch' },
      { say: 'You are winning. Give checkmate, and don\u2019t stalemate him.', fen: 'k7/8/1K6/8/8/8/2Q5/8 w - - 0 1', best: mates, no: 'Not mate, he still gets away. Look at the back row.', stale: 'Stalemate! He has no move and isn\u2019t in check, so it is a draw. You had a whole queen.', then: 'Checkmate. When you are far ahead, ask before every move: can he still move?' },
      { say: 'A game is also drawn when both players agree, when the same position comes up three times, when fifty moves pass with no capture and no pawn move, or when nobody has enough left to give mate, like here.', fen: '8/8/4k3/8/3K4/4N3/8/8 w - - 0 1', read: true, button: 'Next' }] },
    { id: 'castling', name: 'Castling', about: 'Two pieces move at once. Legally.', art: [['K', 1, 3, 3, 3], ['R', 3, 3, 2, 3]], steps: [
      { say: 'Once per game you may move two pieces at once. The king goes two squares toward a rook, and the rook hops to his other side. Move the king from e1 to g1.', fen: '4k3/8/8/8/8/8/5PPP/4K2R w K - 0 1', best: ['O-O'], no: 'Move the king two squares to the right, to g1. The rook comes along by itself.', then: 'Castled. The king is safe and the rook is awake. Two problems, one move.' },
      { say: 'It works on the long side too. The king still goes two squares.', fen: '4k3/8/8/8/8/8/PPP5/R3K3 w Q - 0 1', best: ['O-O-O'], no: 'Two squares to the left, to c1.', then: 'That one is written O-O-O. The short one is O-O.' },
      { say: 'The rules: king and rook have not moved yet, nothing stands between them, and the king is not in check and doesn\u2019t cross or land on an attacked square. One side is closed here. Castle on the other one.', fen: '4kr2/8/8/8/8/8/PPP3PP/R3K2R w KQ - 0 1', best: ['O-O-O'], no: 'That is allowed, but this lesson is about castling. The rook on f8 watches f1, so look at the long side.', then: 'Right. The king would have walked past the rook\u2019s nose on f1.' }] },
    { id: 'enpassant', name: 'En passant', about: 'The rule everybody thinks you made up.', art: [['P', 1, 1, 2, 0], ['p', 2, 1, 2, 1, 'eaten']], steps: [
      { say: 'Your pawn on e5 guards d6 and f6. If a black pawn could sneak past it with the big first step, that would be unfair. Watch.', fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', read: true, plays: 'd5', button: 'And now?' },
      { say: 'So for one move only, you may capture it as if it had taken the small step. Move to d6, and the pawn on d5 disappears.', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', best: ['exd6'], no: 'Your chance would be gone now. Capture diagonally, to the empty square d6.', then: 'En passant, French for \u201Cin passing\u201D. Your friends will say you are cheating. You are not.' },
      { say: 'It works only right after the big step, and only for pawns. Two pawns stand next to yours here, but only the one on a5 moved just now. Take it.', fen: '4k3/8/8/pP1pP3/8/8/8/4K3 w - a6 0 1', best: ['bxa6'], no: 'Capture diagonally from b5, to the empty square a6.', then: 'That was the last strange rule. There are no more, promise.' }] },
    { id: 'opening', name: 'How to start a game', about: 'Four habits that beat most beginners.', art: [['P', 1, 3, 1, 2], ['N', 3, 3, 2, 1]], steps: [
      { say: 'First habit: take the center. Move the e-pawn or the d-pawn two squares.', fen: START, best: ['e4', 'd4'], no: 'It is legal. It is also what beginners do. Try the pawn in front of the king or the queen, two squares.', then: 'The middle of the board is where pieces have the most room.' },
      { say: 'Second habit: get your pieces out, knights and bishops first. Bring out a knight toward the middle.', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', best: ['Nf3', 'Nc3'], no: 'Knights first. Put one where it looks at the center, on f3 or c3.', then: 'Knights on the edge reach half as many squares. Keep them in the middle.' },
      { say: 'Third habit: don\u2019t bring the queen out early, because everybody will chase her. Bring out the bishop instead.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3', best: ['Bc4', 'Bb5', 'Be2'], no: 'Use the bishop on f1 this time, and put it on c4, b5 or e2.', then: 'One move for each piece, and none of them twice.' },
      { say: 'Fourth habit: castle early. You know how.', fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', best: ['O-O'], no: 'Not now. King to g1, two squares.', then: 'Center, pieces, castle. Do that every game and you start better than most people.' }] },
    { id: 'first', name: 'Your first game', about: 'You know enough. Go and lose one.', art: [['K', 1, 3], ['k', 2, 0], ['!', 1.6, 1.5, 1.6, 1.5, 'show']], steps: [
      { say: 'That is all of it. You know every rule there is, which is more than some people who have played for years. Pip learned the rules on Tuesday too, so it is a fair fight.', fen: START, read: true, button: 'Play against Pip', end: () => window.blPlay.start({ ...window.blPlay.now(), who: 'cpu', side: 'w', tc: '0|0', kind: 'bot', power: 'pip' }, null, { once: true }) }] }
  ];
  const done = id => !!(trSave.rules || {})[id], count = () => LESSONS.filter(l => done(l.id)).length;
  const go = id => { history.pushState(id ? { rule: id } : null, '', '#rules'); draw(); P.root.scrollTop = 0; };

  // ----- the list -----
  function list() {
    const n = count(), next = LESSONS.find(l => !done(l.id)), top = el('div', 'pgTools ruTop'), grid = el('div', 'pgCards ruCards');
    top.append(button('primary', !n ? 'Start with the board' : next ? 'Go on: ' + next.name : 'Play a game', () => next ? go(next.id) : window.blGo('play')),
      el('span', 'pgCount', next ? n + ' of ' + LESSONS.length + ' done' : 'All ' + LESSONS.length + ' done. You are officially dangerous, mostly to yourself.'), meter(n, LESSONS.length));
    LESSONS.forEach((l, i) => {
      const b = button('pgCard' + (done(l.id) ? ' done' : ''), undefined, () => go(l.id)), t = el('div');
      t.append(el('strong', '', (i + 1) + '. ' + l.name), el('span', '', l.about)); if (done(l.id)) t.append(el('em', '', '\u2713 Done'));
      b.append(window.blMini(l.art), t); window.blMiniPlay(b); grid.append(b);
    });
    P.body.replaceChildren(top, grid);
  }

  // ----- one lesson -----
  function lesson(L) {
    const wrap = el('div', 'pgOne'), left = el('div', 'pgOneBoard'), right = el('div', 'pgOneText ruText'), say = el('p', 'ruSay'), note = el('p', 'ruNote'), bar = meter(0, 1), where = el('p', 'pgCount'), acts = el('div', 'pgActs');
    note.setAttribute('role', 'status');
    let at = 0, wrong = 0, moves = 0, left2 = new Set(), ready = false, walker = null;
    const B = window.blTry({ label: L.name, pick, tap: press });
    const next = button('primary', 'Next', () => ready ? forward() : 0), help = button('', 'Show me', show1), again = button('', 'Start over', () => load());
    left.append(B.el); acts.append(next, help, again);
    const N = LESSONS.indexOf(L), head = el('h3', '', L.name);
    right.append(el('p', 'pgCount', 'Lesson ' + (N + 1) + ' of ' + LESSONS.length), head, bar, where, say, note, acts);
    wrap.append(left, right); P.body.replaceChildren(wrap);

    const S1 = () => L.steps[at], sq = s => (8 - s[1]) * 8 + FILES.indexOf(s[0]);
    const free = st => !st.b.includes('K') || !st.b.includes('k');   // lessons with a few pieces have no kings, so no rules about check either
    function load() {
      const s = S1(), st = fromFen(s.fen);
      wrong = moves = 0; walker = s.stars ? st.b.findIndex(p => p && p !== 'P') : null; left2 = new Set((s.stars || []).map(sq)); ready = !!s.read;
      say.textContent = s.say; note.textContent = ''; note.className = 'ruNote';
      bar.firstChild.style.width = 100 * at / L.steps.length + '%'; where.textContent = 'Step ' + (at + 1) + ' of ' + L.steps.length;
      B.set(st, { side: s.tap || s.read ? '' : 'w', free: free(st), only: walker }); stars();
      buttons();
      if (s.plays) setTimeout(() => { if (S1() === s && B.st === st) B.play(R.find(st, s.plays)); }, 700);
    }
    function buttons() {
      const s = S1();
      next.textContent = s.button || (ready && at === L.steps.length - 1 ? after() : 'Next'); next.hidden = !ready;
      help.hidden = ready; again.hidden = ready || !s.stars || !moves;
    }
    const after = () => { const n = LESSONS.find((x, i) => i > N && !done(x.id)) || LESSONS.find(x => x !== L && !done(x.id)); return n ? 'Next: ' + n.name : 'All lessons'; };
    const stars = () => B.marks([...left2].map(i => [i, 'star']));
    const tell = (text, cls) => { note.textContent = text; note.className = 'ruNote' + (cls ? ' ' + cls : ''); };
    function right1(text) { ready = true; Snd.good(); tell(text, 'yes'); B.lock(); buttons(); next.focus({ preventScroll: true }); }
    function no(text) { wrong++; Snd.bad(); tell(text, 'no'); if (wrong > 1) hint(); }

    // moves
    function pick(m) {
      const s = S1(), was = B.st; tell('');
      if (s.stars) {
        moves++;
        return void B.play(m).then(ok => {
          if (!ok) return;
          left2.delete(m.to); walker = m.to; B.set({ ...B.st, turn: 'w' }, { side: 'w', free: true, only: walker }); stars(); buttons();   // nobody else is playing here
          if (!left2.size) right1(moves <= s.par ? 'All of them, in ' + many(moves, 'move') + '. Perfect.' : 'Done in ' + many(moves, 'move') + '. It can be done in ' + s.par + ', in case you have something to prove.');
          else Snd.forMove('Ra1');
        });
      }
      const n = R.make(was, m), good = typeof s.best === 'function' ? s.best(was, m, n) : s.best.some(x => { const y = free(was) ? R.std(() => sanMove(was, x, genPseudo(was))) : R.find(was, x); return y && y.from === m.from && y.to === m.to; });
      B.play(m).then(ok => {
        if (!ok) return;
        if (good) { B.marks([[m.from, 'was'], [m.to, 'ok']]); return right1(s.then || 'Good.'); }
        B.marks([[m.from, 'was'], [m.to, 'bad']]); B.lock(); no(s.stale && stuck(n) ? s.stale : s.no);
        setTimeout(() => { if (S1() === s && !ready) { B.set(was, { side: 'w', free: free(was) }); if (wrong > 1) hint(); } }, s.stale && stuck(n) ? 1800 : 1000);
      });
    }
    function answer() {   // a move that is right, for Show me
      const s = S1(), st = B.st, all = free(st) ? R.std(() => genPseudo(st)) : R.legal(st);
      if (s.stars) return road(st, walker);
      return all.find(m => (!m.promo || m.promo === 'q') && (typeof s.best === 'function' ? s.best(st, m, R.make(st, m)) : s.best.some(x => R.std(() => sanMove(st, x, all)) === m)));
    }
    function road(st, from) {   // the first move of the shortest way over the stars that are left
      const goal = [...left2], seen = new Set(), q = [{ st, from, got: 0, first: null }];
      for (const x of q) for (const m of R.std(() => genPseudo(x.st))) {
        if (m.from !== x.from || m.cap) continue;
        const k = goal.indexOf(m.to), got = k < 0 ? x.got : x.got | 1 << k, first = x.first || m; if (got === (1 << goal.length) - 1) return first;
        const key = m.to + '|' + got; if (seen.has(key)) continue; seen.add(key);
        q.push({ st: { ...R.make(x.st, m), turn: 'w' }, from: m.to, got, first });
      }
      return null;
    }
    function hint() {
      const s = S1(); if (s.tap) { const t = s.tap.map(sq).find(i => !tapped.has(i)); B.marks([...[...tapped].map(i => [i, 'ok']), [t, 'hint']]); return; }
      const m = answer(); if (m) B.arrows([{ from: m.from, to: m.to }]);
    }
    function show1() { hint(); }

    // squares
    let tapped = new Set(); const load0 = load; load = () => { tapped = new Set(); load0(); };
    function press(i) {
      const s = S1(); if (!s.tap || ready || tapped.has(i)) return;
      if (!s.tap.includes(sqName(i))) { B.marks([...[...tapped].map(x => [x, 'ok']), [i, 'bad']]); return no(s.no.replace('{sq}', sqName(i))); }
      tapped.add(i); B.marks([...tapped].map(x => [x, 'ok'])); tell('');
      if (s.any || tapped.size === s.tap.length) right1(s.then || (tapped.size > 1 ? 'Yes, that is all of them.' : 'Yes, that is ' + sqName(i) + '.')); else { Snd.good(); tell(many(s.tap.length - tapped.size, 'more square').replace('more squares', 'more') + ' to go.'.replace('to go.', 'to find.')); }
    }

    function forward() {
      const s = S1();
      if (at < L.steps.length - 1) { at++; load(); return void B.el.querySelector('[tabindex="0"]')?.focus({ preventScroll: true }); }
      const first = !done(L.id), n = LESSONS.find((x, i) => i > N && !done(x.id)) || LESSONS.find(x => x !== L && !done(x.id));
      (trSave.rules = trSave.rules || {})[L.id] = 1; trStore();
      if (first) { window.StreakCore?.hit(); applySettings(); }   // it counts for the daily streak, and the flame is drawn again
      if (s.end) return s.end();
      if (first && !n) { Snd.win(); Confetti.fire(1); }
      go(n ? n.id : '');
    }
    load();
  }

  function draw() { const L = LESSONS.find(l => l.id === history.state?.rule); back.textContent = L ? 'All lessons' : 'Back to Train'; back.onclick = () => L ? go('') : window.blGo('train'); if (L) lesson(L); else list(); }
  window.blRulesList = LESSONS;
  window.blPages.rules = () => { draw(); if (P.root.hidden) P.root.scrollTop = 0; show(P); };
})();
