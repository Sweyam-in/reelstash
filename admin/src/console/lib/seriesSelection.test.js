import test from 'node:test';
import assert from 'node:assert/strict';
import { inTitleOrder, suggestSeriesName, toggleSelection } from './seriesSelection.js';

test('orders parts by number', () => {
  assert.deepEqual(inTitleOrder([{ title: 'A Part 10' }, { title: 'A Part 2' }]).map(v => v.title), ['A Part 2', 'A Part 10']);
});

test('suggests the shared start of the titles', () => {
  assert.equal(suggestSeriesName(['MBZ - Inspection Part 1', 'MBZ - Inspection Part 2']), 'MBZ - Inspection');
  assert.equal(suggestSeriesName(['Team Play - Chapter 1: A', 'Team Play - Chapter 2: B']), 'Team Play');
  assert.equal(suggestSeriesName(['Alpha', 'Beta']), '');
  assert.equal(suggestSeriesName(['Alpha']), '');
});

test('shift-click selects and clears a range', () => {
  const ids = [1, 2, 3, 4];
  assert.deepEqual(toggleSelection([1], ids, 3, true, 1, true), [1, 2, 3]);
  assert.deepEqual(toggleSelection([1, 2, 3, 4], ids, 2, false, 4, true), [1]);
  assert.deepEqual(toggleSelection([1], ids, 3, true, 1, false), [1, 3]);
});
