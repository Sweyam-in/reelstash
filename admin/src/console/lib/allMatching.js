// "Select all matching": reads every title the current filters match, a page at a time.

export const PAGE_LIMIT = 200; // the server's largest page
export const SELECT_LIMIT = 1000; // the server's largest bulk request

export async function fetchAllMatching(fetchPage, query, max = SELECT_LIMIT) {
  const found = new Map();
  for (let offset = 0; offset < max; offset += PAGE_LIMIT) {
    const { items = [], total = 0 } = await fetchPage({ ...query, limit: Math.min(PAGE_LIMIT, max - offset), offset });
    items.forEach(item => found.set(item.id, item));
    if (!items.length || offset + items.length >= total) break;
  }
  return [...found.values()];
}
