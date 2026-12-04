// Title list sorting: the server's sort keys, and the column headings that switch between them.
// Each column lists its key for the direction a first click gives, then the reverse.
export const SORTS = [
  ['', 'Newest first'], ['oldest', 'Oldest first'], ['title', 'Title A–Z'], ['title_desc', 'Title Z–A'],
  ['size', 'Largest'], ['size_asc', 'Smallest'], ['duration', 'Longest'], ['duration_asc', 'Shortest'],
];
const COLUMNS = {
  title: [['title', 'asc'], ['title_desc', 'desc']],
  length: [['duration', 'desc'], ['duration_asc', 'asc']],
  size: [['size', 'desc'], ['size_asc', 'asc']],
  added: [['', 'desc'], ['oldest', 'asc']],
};

/** Which column the sort key orders, and which way. */
export function sortState(key) {
  for (const [by, options] of Object.entries(COLUMNS)) {
    const found = options.find(([k]) => k === key);
    if (found) return { by, dir: found[1] };
  }
  return sortState('');
}

/** The key after clicking a column heading: its natural order first, reversed on a second click. */
export function nextSort(key, column) {
  const [first, second] = COLUMNS[column];
  return key === first[0] ? second[0] : first[0];
}
