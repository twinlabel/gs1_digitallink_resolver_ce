import test from 'node:test';
import assert from 'node:assert';
import { layout, originLabel } from './layout.js';

test('connected cards occupy successive columns without overlapping', () => {
  const g = {
    nodes: [{ id: 'a', type: 'scope', data: {} }, { id: 'b', type: 'request', data: {} }],
    edges: [{ id: 'a->b', source: 'a', target: 'b' }],
  };
  const out = layout(g);
  assert.ok(out.nodes[1].position.x > out.nodes[0].position.x + out.nodes[0].style.width);
});

test('origin label only for inherited values', () => {
  assert.equal(originLabel({ inherited: true, origin: 'Brand' }), 'from Brand');
  assert.equal(originLabel({ inherited: false, origin: 'Brand' }), null);
});
