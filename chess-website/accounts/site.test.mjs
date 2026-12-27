// Keeps the split-up page whole: every file of the site has a place, and every place has a file.
// sw.js saves exactly the files that index.html and js/lazy.js name, so a file that is missing there would not work without internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../public/', import.meta.url), text = f => readFileSync(new URL(f, root), 'utf8');
const list = (dir, end) => readdirSync(new URL(dir, root)).filter(f => f.endsWith(end)).map(f => dir + f);
const files = [...list('js/', '.js'), ...list('js/core/', '.js'), ...list('css/', '.css'), ...list('css/core/', '.css')];
const page = text('index.html'), lazy = text('js/lazy.js');
const named = [...new Set((page + lazy).match(/\b(?:js|css)\/[\w./-]+\.(?:js|css)\b/g))];

test('every js and css file is named in index.html or js/lazy.js', () => {
  assert.deepEqual(files.filter(f => !named.includes(f) && f !== 'js/admin.js'), []);   // the owner panel is loaded by js/ghost.js, for owners only
});
test('every file that is named exists', () => assert.deepEqual(named.filter(f => !files.includes(f)), []));
test('every lazy pack has its place in index.html', () => {
  for (const [, name] of lazy.matchAll(/^ {4}(\w+): \{ (?:css|js):/gm)) assert.ok(page.includes(`blLazy.here('${name}')`), name);
});
