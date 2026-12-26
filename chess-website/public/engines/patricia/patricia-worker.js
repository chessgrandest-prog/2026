// Runs the Patricia chess engine (MIT, see LICENSE.txt) in a Web Worker, spoken to in UCI,
// one command per message. A search runs to its end: to stop one early, terminate the worker.
'use strict';
importScripts('patricia.js');
const engine = Patricia({
  locateFile: () => new URL('patricia-5.1.wasm', self.location.href).href,
  print: line => { if (!/ (lower|upper)bound /.test(line)) postMessage(line); },
  printErr: line => console.warn('Patricia:', line)
}).then(m => { m._patricia_init(); return m; });
engine.catch(e => postMessage('info string error ' + e));
onmessage = e => engine.then(m => m.ccall('patricia_command', null, ['string'], [String(e.data)])).catch(x => postMessage('info string error ' + x));
