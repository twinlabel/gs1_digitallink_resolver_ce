import test from 'node:test';
import assert from 'node:assert/strict';
import { styleProblems, hasError, frameGeometry, patternCells, composeSvg, guidelineFor, DEFAULT_STYLE } from './lib/qr.js';

test('default style is valid and light-on-dark or low contrast is an error', () => {
  assert.equal(hasError(styleProblems(DEFAULT_STYLE)), false);
  assert.equal(hasError(styleProblems({ fg: '#FFFFFF', bg: '#000000' })), true);
  assert.equal(hasError(styleProblems({ fg: '#999999' })), true);
});

test('the circle encloses the whole quiet-zone square', () => {
  const count = 29;
  const g = frameGeometry(count, 'circle');
  const half = (count + 8) / 2;
  const corner = Math.hypot(half, half);
  assert.ok(g.circle.r - g.circle.ring / 2 >= corner - 1e-9);
  assert.equal(g.codeOffset * 2 + count, g.size);
  assert.equal(frameGeometry(count, 'none').codeOffset, 4);
});

test('composeSvg nests the code inside the frame', () => {
  const svg = composeSvg('<?xml version="1.0"?><svg width="300" height="300" viewBox="0 0 300 300"><rect/></svg>', 29, DEFAULT_STYLE);
  assert.match(svg, /<circle /);
  assert.match(svg, /<svg viewBox="0 0 300 300" x="[\d.]+" y="[\d.]+" width="29" height="29">/);
  assert.doesNotMatch(svg, /<\?xml/);
});

test('an enforced corporate guideline wins over the brand', () => {
  const corp = { qr: { style: { dots: 'dots' }, enforce: true } };
  const brand = { qr: { style: { dots: 'square' } } };
  assert.equal(guidelineFor(corp, brand).style.dots, 'dots');
  assert.equal(guidelineFor({ qr: { style: { dots: 'dots' } } }, brand).style.dots, 'square');
  assert.equal(guidelineFor({}, {}), null);
});

test('border width and the dot-style fill', () => {
  const thin = frameGeometry(29, 'circle', { width: 1 });
  const thick = frameGeometry(29, 'circle', { width: 6 });
  assert.equal(thin.circle.ring, 1);
  assert.equal(thick.circle.ring, 6);
  const g = frameGeometry(29, 'circle', { width: 2, pattern: true });
  const cells = patternCells(29, g);
  assert.ok(cells.length > 50);
  const lo = g.codeOffset - 4; const hi = g.codeOffset + 29 + 4;
  // never inside the quiet-zone square, never outside the circle
  assert.ok(cells.every(([x, y]) => x + 1 <= lo + 1e-9 || x >= hi - 1e-9 || y + 1 <= lo + 1e-9 || y >= hi - 1e-9));
  assert.ok(cells.every(([x, y]) => Math.hypot(x + 0.5 - g.circle.cx, y + 0.5 - g.circle.cy) < g.circle.r - g.circle.ring / 2));
  const svg = composeSvg('<svg width="1" height="1"></svg>', 29, { dots: 'dots', pattern: true });
  assert.match(svg, /<g><circle /);
});
