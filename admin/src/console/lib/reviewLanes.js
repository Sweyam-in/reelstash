// Review sorts provider match suggestions by how much thought each needs:
//   quick   one clear winner (90% or more, at least 10 points ahead of the next)
//   batch   episodes of one show and season, decided together
//   look    everything else: close candidates, low scores, no candidates
// Pure functions so the console and the tests agree.

export const QUICK_SCORE = 90;
export const QUICK_GAP = 10;

const EPISODE = /^(.+?)[\s._-]+s(\d{1,2})[\s._-]?e\d{1,3}/i;

const topTwo = item => {
  const sorted = [...(item.candidates || [])].sort((a, b) => (b.score || 0) - (a.score || 0));
  return [sorted[0], sorted[1]];
};

export function bestCandidate(item) {
  return topTwo(item)[0] || null;
}

export function isQuickWin(item) {
  const [first, second] = topTwo(item);
  if (!first || (first.score || 0) < QUICK_SCORE) return false;
  return !second || (first.score || 0) - (second.score || 0) >= QUICK_GAP;
}

// "Kitchen.Brigade.S05E03.1080p.mkv" → "Kitchen Brigade · Season 5"
export function batchKey(item) {
  const match = EPISODE.exec(item.fileName || item.title || '');
  if (!match) return null;
  const show = match[1].replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
  return `${show.replace(/\b\w/g, c => c.toUpperCase())} · Season ${Number(match[2])}`;
}

// Why an item is not a quick win, in words.
export function reasonFor(item) {
  const [first, second] = topTwo(item);
  if (!first) return 'No candidates found';
  const top = Math.round(first.score || 0);
  if (second && top - Math.round(second.score || 0) < QUICK_GAP) return `Two close candidates (${top}% and ${Math.round(second.score || 0)}%)`;
  if (top < QUICK_SCORE) return `Best candidate is ${top}%`;
  return 'Needs a look';
}

export function laneItems(items = []) {
  const groups = new Map();
  for (const item of items) {
    const key = batchKey(item);
    if (key) groups.set(key, [...(groups.get(key) || []), item]);
  }
  const batches = [...groups.entries()].filter(([, list]) => list.length >= 2).map(([key, list]) => ({ key, items: list }));
  const inBatch = new Set(batches.flatMap(b => b.items.map(i => i.mediaItemId)));
  const rest = items.filter(i => !inBatch.has(i.mediaItemId));
  return {
    quick: rest.filter(isQuickWin),
    batches,
    look: rest.filter(i => !isQuickWin(i)),
  };
}
