import test from 'node:test';
import assert from 'node:assert';
import { layout, originLabel } from './layout.js';

test('layout positions every node top to bottom', () => {
  const g = {
    nodes: [{ id: 'a', type: 'scope', data: {} }, { id: 'b', type: 'request', data: {} }],
    edges: [{ id: 'a->b', source: 'a', target: 'b' }],
  };
  const out = layout(g);
  assert.ok(out.nodes[1].position.y > out.nodes[0].position.y);
});

test('origin label only for inherited values', () => {
  assert.equal(originLabel({ inherited: true, origin: 'Brand' }), 'from Brand');
  assert.equal(originLabel({ inherited: false, origin: 'Brand' }), null);
});
