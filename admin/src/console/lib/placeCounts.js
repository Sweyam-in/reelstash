import { useEffect } from 'react';
import { DATA_CHANGED_EVENT, getAnalytics, getLibraries } from '../../api';
import { useResource } from './useResource';

// Counts shown beside Library's tabs (Titles 12,408 · People 2,316 …), from the totals the server
// already reports. Other places show no counts.
export function usePlaceCounts(placeId) {
  const on = placeId === 'library';
  const data = useResource(() => (on ? Promise.all([getAnalytics().catch(() => null), getLibraries().then(r => r.items || []).catch(() => null)]) : Promise.resolve(null)), [on]);
  const { reload } = data;
  // Deleting or adding something changes these totals; a bulk change settles before they are read.
  useEffect(() => {
    if (!on) return undefined;
    let timer;
    const changed = () => { clearTimeout(timer); timer = setTimeout(reload, 400); };
    window.addEventListener(DATA_CHANGED_EVENT, changed);
    return () => { clearTimeout(timer); window.removeEventListener(DATA_CHANGED_EVENT, changed); };
  }, [on, reload]);
  if (!on || !data.data) return {};
  const [analytics, libraries] = data.data;
  return {
    videos: analytics?.totalMediaItems,
    performers: analytics?.totalPerformers,
    studios: analytics?.totalStudios,
    libraries: libraries?.length,
  };
}
