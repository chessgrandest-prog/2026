/* FPS Chess: the announcer. The words on the screen come from whoever calls it; this file only decides whether they are also spoken,
   and it keeps itself short: one line at a time, and a pause after each. The voice is one the computer already has (nothing is
   downloaded and nothing is sent anywhere), so without one there are just the words and the fanfare. */
const GAP = 9, SOON = 2.5;   // seconds of silence after a line. SOON: the same for lines that can't wait
/* The same thing in other words, so nobody hears a line twice in a row. The first one is the name everybody uses for it. They come exactly as often as before */
const MORE = {
  'Victory':['Victory', 'You win. Somebody had to', 'Well played. Mostly', 'That is a win'], 'Defeat':['Defeat', 'You lost', 'Not your day', 'Better luck next life'], 'Nobody wins':['Nobody wins', 'A draw. How moving', 'All that, for nothing'], 'Overrun':['Overrun', 'The pawns send their regards', 'Too many of them'],
  'Double kill':['Double kill', 'Two for one', 'A fork'], 'Triple kill':['Triple kill', 'Three in one go', 'That is a family'], 'Quadruple kill':['Quadruple kill', 'Four. Really'], 'Somebody stop them':['Somebody stop them', 'This is getting out of hand', 'Is anybody left'],
  'Three in a row':['Three in a row', 'On a roll', 'No survivors'], 'Give them a hand':['Give them a hand', 'You have a free hand', 'Touch move'], 'Look up':['Look up', 'Above you', 'Incoming'],
  'That was embarrassing':['That was embarrassing', 'Let us not speak of this', 'Your mother saw that', 'I would resign'], 'Flag lost':['Flag lost', 'There goes a flag', 'They took a flag'], 'One minute left':['One minute left', 'Sixty seconds', 'Last minute'],
  'Overtime':['Overtime', 'Nobody wins yet', 'One more', 'Sudden death'], 'Long live the king':['Long live the king', 'The king is dead', 'Off with their head', 'That crown was loose anyway'],
  'Promotion':['Promotion', 'It is a queen now', 'You let it promote'], 'Last one standing':['Last one standing', 'And then there was one', 'Nobody else made it'],
  'Your majesty':['Your majesty', 'The pawn is a king', 'All hail'], 'Long live the queen':['Long live the queen', 'You are very large now', 'Mind your head'],
  'Death by grenade':['Death by grenade', 'Boom', 'It was ticking'], 'Death by horseshoe':['Death by horseshoe', 'Not so lucky', 'Shod'], 'Death by throwing knife':['Death by throwing knife', 'Pinned', 'Straight to the point'], 'Death by boulder':['Death by boulder', 'Rolled over', 'Rock wins'], 'Death by crown':['Death by crown', 'Crowned', 'Heavy is the head'], 'Death by scepter':['Death by scepter', 'Knighted', 'Royal treatment']
}, ROOT = {}, was = {}; for (const k in MORE) for (const t of MORE[k]) ROOT[t] = k;
export function line(text){   // one of the ways to say it. For whoever also writes it on the screen: ask here first, then give speak() what you got
  const l = MORE[text]; if (!l) return text; const q = l.filter(t => t !== was[text]); return was[text] = q[Math.floor(Math.random() * q.length)];
}
export function makeAnnouncer(cfg){   // cfg(): the settings
  const S = typeof speechSynthesis === 'undefined' ? null : speechSynthesis; let voice = null, last = -99, said = {};
  const pick = () => { const l = S.getVoices().filter(v => /^en/i.test(v.lang) && v.localService); voice = l.find(v => /david|george|daniel|mark|james|male\b(?<!female)/i.test(v.name)) || l[0] || null; };   // only voices on this computer
  if (S){ try { pick(); S.addEventListener('voiceschanged', pick); } catch (e){} }
  return {
    // soon: it can't wait. rare: at most once in this many seconds
    speak(text, {soon = false, rare = 0} = {}){
      const now = performance.now() / 1000, c = cfg(); if (!S || !voice || !c.voice || c.muted || !c.vol || !c.va) return false;
      if (now - last < (soon ? SOON : GAP) || (rare && now - (said[ROOT[text] || text] || -999) < rare)) return false; last = now; said[ROOT[text] || text] = now; if (Object.hasOwn(MORE, text) && was[text] !== text) text = line(text);
      try { S.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.volume = Math.min(1, c.vol * c.va / 1e4); u.rate = 1.02; u.pitch = .55; S.speak(u); } catch (e){ return false; } return true;
    },
    hush(){ try { if (S) S.cancel(); } catch (e){} }
  };
}
