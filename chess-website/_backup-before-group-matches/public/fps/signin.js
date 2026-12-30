/* Blunderground: signing in happens on the main site, because that is also where a new account takes over what this browser has saved.
   js/core/account.js there reads this note, and sends them straight back here afterwards. */
export function signIn(){ try { sessionStorage.setItem('chessfile.back', JSON.stringify({to:'fps.html', at:Date.now()})); } catch (e){} location.href = './#profile'; }
export function signBtn(text = 'Sign in or create an account'){ const b = document.createElement('button'); b.type = 'button'; b.className = 'go'; b.textContent = text; b.onclick = signIn; return b; }
