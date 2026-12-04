// Helpers for acting on several selected titles at once.

const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Titles in reading order, so "Part 2" comes before "Part 10". */
export const inTitleOrder = videos => [...videos].sort((a, b) => natural.compare(a.title, b.title));

/** The words every title starts with, minus a trailing "Part", "Chapter" and so on: a name to start from. */
export function suggestSeriesName(titles) {
  if (titles.length < 2) return '';
  const words = titles.map(t => t.trim().split(/\s+/));
  let length = 0;
  while (length < words[0].length && words.every(w => w[length]?.toLowerCase() === words[0][length].toLowerCase())) length += 1;
  return words[0].slice(0, length).join(' ')
    .replace(/(?:[\s\-–—:|,#(\[]+(?:part|pt\.?|chapter|ch\.?|episode|ep\.?|vol\.?|volume|scene)?)+[\s\-–—:|,#(\[.]*$/i, '')
    .trim();
}

/** The selection after clicking one row's box; with `range`, every row back to the last one clicked follows it. */
export function toggleSelection(selected, ids, id, checked, anchor, range) {
  const from = ids.indexOf(anchor);
  const to = ids.indexOf(id);
  const changed = range && from >= 0 && to >= 0 ? ids.slice(Math.min(from, to), Math.max(from, to) + 1) : [id];
  return checked ? [...selected, ...changed.filter(x => !selected.includes(x))] : selected.filter(x => !changed.includes(x));
}
