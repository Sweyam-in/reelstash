import test from 'node:test';
import assert from 'node:assert/strict';
import { SORTS, nextSort, sortState } from './titleSort.js';

test('a heading sorts its natural way first and reverses on the next click', () => {
  assert.equal(nextSort('', 'title'), 'title');
  assert.equal(nextSort('title', 'title'), 'title_desc');
  assert.equal(nextSort('title_desc', 'title'), 'title');
  assert.equal(nextSort('title', 'size'), 'size');
  assert.equal(nextSort('', 'added'), 'oldest');
});

test('every sort key shows on a column', () => {
  for (const [key] of SORTS) assert.ok(sortState(key).by);
  assert.deepEqual(sortState('size_asc'), { by: 'size', dir: 'asc' });
  assert.deepEqual(sortState('nonsense'), { by: 'added', dir: 'desc' });
});
