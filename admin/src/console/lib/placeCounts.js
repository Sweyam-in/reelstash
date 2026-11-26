import { getAnalytics, getLibraries } from '../../api';
import { useResource } from './useResource';

// Counts shown beside Library's tabs (Titles 12,408 · People 2,316 …), from the totals the server
// already reports. Other places show no counts.
export function usePlaceCounts(placeId) {
  const on = placeId === 'library';
  const data = useResource(() => (on ? Promise.all([getAnalytics().catch(() => null), getLibraries().then(r => r.items || []).catch(() => null)]) : Promise.resolve(null)), [on]);
  if (!on || !data.data) return {};
  const [analytics, libraries] = data.data;
  return {
    videos: analytics?.totalMediaItems,
    performers: analytics?.totalPerformers,
    studios: analytics?.totalStudios,
    libraries: libraries?.length,
  };
}
