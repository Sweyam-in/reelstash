import { useCallback, useRef } from 'react';

/**
 * Keeps a list's toolbar and column headings in view while the page scrolls. The headings need to
 * know how tall the toolbar is (it wraps), and can only stick while the table fits its panel: a
 * wider one has to scroll sideways, which traps `position: sticky` inside it.
 */
export function useStickyList() {
  const cleanup = useRef(null);
  return useCallback(node => {
    cleanup.current?.();
    cleanup.current = null;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const head = node.querySelector('.booth-list-head');
      node.style.setProperty('--booth-list-head-h', `${head?.offsetHeight || 0}px`);
      const table = node.querySelector('table');
      node.toggleAttribute('data-fits', !!table && table.offsetWidth <= node.clientWidth);
    };
    const resize = new ResizeObserver(measure);
    const watch = () => {
      resize.disconnect();
      [node, node.querySelector('.booth-list-head'), node.querySelector('table')].forEach(el => el && resize.observe(el));
      measure();
    };
    // The table comes and goes with loading, empty and error states.
    const changes = new MutationObserver(watch);
    changes.observe(node, { childList: true, subtree: true });
    watch();
    cleanup.current = () => { resize.disconnect(); changes.disconnect(); };
  }, []);
}
