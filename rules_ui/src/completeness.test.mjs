import test from 'node:test';
import assert from 'node:assert/strict';
import { completeness } from './lib/completeness.js';

const view = (...links) => ({ effective: { links: links.map((l, i) => ({ id: String(i), inherited: false, ...l })) } });

test('a product without links scores 0 and starts with the product page', () => {
  const c = completeness(view());
  assert.equal(c.score, 0);
  assert.equal(c.empty, true);
  assert.equal(c.next.key, 'pip');
});

test('product page counts for 40, a second language adds 10', () => {
  assert.equal(completeness(view({ linktype: 'gs1:pip', language: 'en' })).score, 40);
  assert.equal(completeness(view({ linktype: 'gs1:pip', language: 'en' }, { linktype: 'gs1:pip', language: 'sv' })).score, 50);
});

test('optional types add 10 each and everything adds up to 100', () => {
  const all = ['pip', 'recipeInfo', 'sustainabilityInfo', 'certificationInfo', 'packagingInfo', 'safetyInfo']
    .map((t) => ({ linktype: 'gs1:' + t, language: 'en' }));
  assert.equal(completeness(view(...all, { linktype: 'gs1:pip', language: 'sv' })).score, 100);
});

test('inherited links count and say where they come from', () => {
  const c = completeness(view({ linktype: 'gs1:pip', language: 'en', inherited: true, origin_name: 'Fjord Juice' }));
  const pip = c.items.find((i) => i.key === 'pip');
  assert.equal(pip.done, true);
  assert.equal(pip.origin, 'Fjord Juice');
});
