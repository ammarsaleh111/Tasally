import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// Source-level preliminary checks adapted from the audit. Rendered browser
// checks must supersede these when the accessibility changes land.
const read = path => readFileSync(path, 'utf8');
const routes = ['src/app/ar/tasally/page.jsx', 'src/app/ar/games/page.jsx', 'src/app/ar/daily-brain-games/page.jsx'];
test('A11Y-006a: Arabic route group declares language and direction', () => {
  assert.ok(routes.every(existsSync), 'Revisit test after route changes');
  const file = ['src/app/ar/layout.jsx', 'src/app/ar/layout.js', 'src/app/ar/layout.tsx'].find(existsSync);
  assert.ok(file, 'Arabic layout missing');
  assert.match(read(file), /lang=["']ar["']/);
  assert.match(read(file), /dir=["']rtl["']/);
});
test('A11Y-006b: root document does not force English for every locale', () => {
  const html = /<html[^>]*>/.exec(read('src/app/layout.js'))?.[0];
  assert.ok(html, 'Root document tag missing; revisit test');
  assert.doesNotMatch(html, /lang=["']en["']/);
});
test('A11Y-009: all audited game surfaces contain a live region', () => {
  const surfaces = [
    'src/app/games/connections/page.jsx', 'src/app/games/waffle/page.js',
    'src/app/games/combinations/page.js', 'src/app/games/numbers/page.jsx',
    'src/app/games/trivia/page.jsx', 'src/app/games/spelling/SpellingGame.jsx',
    'src/app/games/strands/StrandsGame.jsx',
  ];
  assert.match(read('src/components/GameHeader.jsx'), /role="status"/);
  assert.match(read('src/components/GameHeader.jsx'), /role="alert"/);
  for (const path of surfaces) {
    assert.match(read(path), /<GameHeader\b[^]*?status=\{/);
    assert.match(read(path), /<GameHeader\b[^]*?outcome=\{/);
  }
  for (const path of ['src/components/WordleGrid.jsx', 'src/app/games/crossword/page.jsx']) {
    assert.match(read(path), /role="status"/);
  }
});
test('A11Y-002: auth inputs have programmatic labels', () => {
  const source = read('src/components/AuthModal.tsx');
  const ids = new Set([...source.matchAll(/htmlFor=["']([^"']+)["']/g)].map(match => match[1]));
  const dynamicIds = new Set([...source.matchAll(/htmlFor=\{(`[^`]+`)\}/g)].map(match => match[1]));
  const inputs = [...source.matchAll(/<input\b[\s\S]*?\/>/g)].map(match => match[0]);
  assert.ok(inputs.length, 'No inputs; revisit test after component changes');
  const missing = inputs.filter(tag => !/aria-label=|aria-labelledby=/.test(tag) && !ids.has(/id=["']([^"']+)["']/.exec(tag)?.[1]) && !dynamicIds.has(/id=\{(`[^`]+`)\}/.exec(tag)?.[1]));
  assert.equal(missing.length, 0);
});
