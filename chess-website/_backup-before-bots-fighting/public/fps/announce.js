/* FPS Chess: the announcer. The words on the screen come from whoever calls it; this file only decides whether they are also spoken,
   and it keeps itself short: one line at a time, and a pause after each. The voice is one the computer already has (nothing is
   downloaded and nothing is sent anywhere), so without one there are just the words and the fanfare. */
const GAP = 9, SOON = 2.5;   // seconds of silence after a line. SOON: the same for lines that can't wait
export function makeAnnouncer(cfg){   // cfg(): the settings
  const S = typeof speechSynthesis === 'undefined' ? null : speechSynthesis; let voice = null, last = -99, said = {};
  const pick = () => { const l = S.getVoices().filter(v => /^en/i.test(v.lang) && v.localService); voice = l.find(v => /david|george|daniel|mark|james|male\b(?<!female)/i.test(v.name)) || l[0] || null; };   // only voices on this computer
  if (S){ try { pick(); S.addEventListener('voiceschanged', pick); } catch (e){} }
  return {
    // soon: it can't wait. rare: at most once in this many seconds
    speak(text, {soon = false, rare = 0} = {}){
      const now = performance.now() / 1000, c = cfg(); if (!S || !voice || !c.voice || c.muted || !c.vol || !c.va) return false;
      if (now - last < (soon ? SOON : GAP) || (rare && now - (said[text] || -999) < rare)) return false; last = now; said[text] = now;
      try { S.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.volume = Math.min(1, c.vol * c.va / 1e4); u.rate = 1.02; u.pitch = .55; S.speak(u); } catch (e){ return false; } return true;
    },
    hush(){ try { if (S) S.cancel(); } catch (e){} }
  };
}
