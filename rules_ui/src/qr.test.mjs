import test from 'node:test';
import assert from 'node:assert/strict';
import { styleProblems, hasError, frameGeometry, composeSvg, guidelineFor, DEFAULT_STYLE } from './lib/qr.js';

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
