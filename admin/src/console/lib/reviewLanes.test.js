import test from 'node:test';
import assert from 'node:assert/strict';
import { batchKey, bestCandidate, isQuickWin, laneItems, reasonFor } from './reviewLanes.js';

const item = (id, fileName, ...scores) => ({ mediaItemId: id, fileName, candidates: scores.map((score, i) => ({ provider: 'tmdb', externalId: `${id}-${i}`, title: `T${i}`, score })) });

test('a quick win has one clear winner', () => {
  assert.equal(isQuickWin(item(1, 'charade.mkv', 95)), true);
  assert.equal(isQuickWin(item(2, 'charade.mkv', 95, 80)), true);
  assert.equal(isQuickWin(item(3, 'metropolis.mkv', 92, 88)), false);
  assert.equal(isQuickWin(item(4, 'detour.mkv', 70)), false);
  assert.equal(isQuickWin(item(5, 'nothing.mkv')), false);
});

test('episodes of one show and season share a batch key', () => {
  assert.equal(batchKey({ fileName: 'Kitchen.Brigade.S05E03.1080p.mkv' }), 'Kitchen Brigade · Season 5');
  assert.equal(batchKey({ fileName: 'kitchen brigade s05e04.mkv' }), 'Kitchen Brigade · Season 5');
  assert.equal(batchKey({ fileName: 'Metropolis (1927).mkv' }), null);
});

test('items go to exactly one lane, batches first', () => {
  const items = [item(1, 'Show.S01E01.mkv', 95), item(2, 'Show.S01E02.mkv', 60), item(3, 'Film.mkv', 96), item(4, 'Other.mkv', 91, 89), item(5, 'Lone.S02E01.mkv', 97)];
  const lanes = laneItems(items);
  assert.deepEqual(lanes.batches.map(b => [b.key, b.items.map(i => i.mediaItemId)]), [['Show · Season 1', [1, 2]]]);
  assert.deepEqual(lanes.quick.map(i => i.mediaItemId), [3, 5]);
  assert.deepEqual(lanes.look.map(i => i.mediaItemId), [4]);
});

test('the reason says why an item needs a look', () => {
  assert.equal(reasonFor(item(1, 'a.mkv', 92, 88)), 'Two close candidates (92% and 88%)');
  assert.equal(reasonFor(item(2, 'a.mkv', 70)), 'Best candidate is 70%');
  assert.equal(reasonFor(item(3, 'a.mkv')), 'No candidates found');
  assert.equal(bestCandidate(item(4, 'a.mkv', 50, 80)).score, 80);
});
