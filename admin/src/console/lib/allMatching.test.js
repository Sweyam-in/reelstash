import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAllMatching } from './allMatching.js';

const server = total => {
  const calls = [];
  const fetchPage = async query => {
    calls.push(query);
    const count = Math.max(0, Math.min(query.limit, total - query.offset));
    return { total, items: Array.from({ length: count }, (_, i) => ({ id: query.offset + i + 1 })) };
  };
  return { calls, fetchPage };
};

test('reads every page and keeps the filters', async () => {
  const { calls, fetchPage } = server(450);
  const all = await fetchAllMatching(fetchPage, { q: 'x' });
  assert.equal(all.length, 450);
  assert.deepEqual(calls.map(c => [c.q, c.offset, c.limit]), [['x', 0, 200], ['x', 200, 200], ['x', 400, 200]]);
});

test('stops at the bulk limit', async () => {
  const { calls, fetchPage } = server(5000);
  assert.equal((await fetchAllMatching(fetchPage, {})).length, 1000);
  assert.equal(calls.length, 5);
});
