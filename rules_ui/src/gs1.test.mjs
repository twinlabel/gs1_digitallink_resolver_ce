import test from 'node:test';
import assert from 'node:assert/strict';
import { gtinProblem, qualifierProblem } from './lib/gs1.js';

test('GTIN check digit', () => {
  assert.equal(gtinProblem('07350000000016'), null);
  assert.match(gtinProblem('07350000000017'), /should be 6/);
  assert.match(gtinProblem('735'), /14 digits/);
});

test('qualifier values', () => {
  assert.equal(qualifierProblem('10', 'LOT-2026.A'), null);
  assert.ok(qualifierProblem('10', 'LOT/1'));
  assert.ok(qualifierProblem('21', 'x'.repeat(21)));
});
