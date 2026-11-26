import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// In-memory cache first (works across StrictMode remounts within the tab), sessionStorage as a
// backstop so a reload of the same history entry still restores.
const cache = new Map();
const MAX_ATTEMPTS = 60;
const HOLD_MS = 6000;

function scrollHost() {
  // The app frame scrolls the document itself (the top bar and sidebar are sticky).
  return document.scrollingElement || document.documentElement;
}

function storageKey(key) { return `rs-scroll:${key}`; }

function readSaved(key) {
  if (cache.has(key)) return cache.get(key);
  try { const raw = sessionStorage.getItem(storageKey(key)); return raw != null ? Number(raw) : null; } catch { return null; }
}

function writeSaved(key, value) {
  cache.set(key, value);
  try { sessionStorage.setItem(storageKey(key), String(value)); } catch { /* private mode, ignore */ }
}

/**
 * Remembers the scroll position of a list page (Library, Favorites, Performers, Studios, …) and
 * restores it when the person comes back with the browser/gesture Back button, so they land where
 * they were instead of at the top. Restoring retries as the infinite list streams more rows in,
 * since the saved offset may be further down than what's rendered yet.
 *
 * An in-app "back" link (e.g. the title page's "← Library") is a fresh navigation, not a POP, so
 * it has no history entry to restore from. Such links pass `state={{ restoreScroll: true }}`, and
 * the position last saved for that same path + query is restored instead.
 *
 * `active` should be true once the page's content is in the DOM (so there's something to scroll).
 * `deps` should include whatever grows as more items load (e.g. `items.length`), so a restore
 * attempt re-fires each time the list gets taller.
 */
export function useScrollRestoration(active, deps = []) {
  const location = useLocation();
  const navType = useNavigationType();
  const pathKey = `path:${location.pathname}${location.search}`;
  // The first entry of a session has the key "default" on every path, so key by entry and path.
  const key = `${location.key}|${location.pathname}${location.search}`;
  const restoreByPath = navType !== 'POP' && Boolean(location.state?.restoreScroll);
  const attemptsRef = useRef(0);
  const doneRef = useRef(false);
  // While a restore is pending, the page is held at `target`: the list may first render stale
  // rows, then re-fetch and shrink, then grow again as pages stream in. Each change re-applies the
  // target, and scroll positions caused by those layout changes are not saved. The hold ends when
  // the person scrolls, taps or presses a key, or after HOLD_MS.
  const pendingRef = useRef(null);

  useEffect(() => { attemptsRef.current = 0; doneRef.current = false; pendingRef.current = null; }, [key]);

  // Any sign of the person moving the page ends the hold at once.
  useEffect(() => {
    const release = () => { pendingRef.current = null; };
    const opts = { passive: true, capture: true };
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(type => window.addEventListener(type, release, opts));
    return () => ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(type => window.removeEventListener(type, release, opts));
  }, []);

  // Save continuously while the page is showing. Every scroll tick is recorded (not just on
  // unmount): React StrictMode's dev-only double-invoke fires this effect's cleanup right after
  // mount, and a save-on-cleanup would stomp the real position with whatever's on screen at that
  // instant (usually 0, before a restore has even run). The page's own scroll is reported on
  // window, never on <html> itself, so that's where to listen.
  useEffect(() => {
    if (!active) return undefined;
    const el = scrollHost();
    if (!el) return undefined;
    const onScroll = () => {
      const pending = pendingRef.current;
      if (pending) {
        if (Date.now() > pending.until) pendingRef.current = null;
        else {
          // Layout moved the page (content shrank and the browser clamped it): put it back.
          if (el.scrollTop < pending.target - 2) el.scrollTop = pending.target;
          return;
        }
      }
      writeSaved(key, el.scrollTop);
      writeSaved(pathKey, el.scrollTop);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [active, key, pathKey]);

  // Restore on the way back, re-applying as more rows load in.
  useEffect(() => {
    if (!active) return;
    const el = scrollHost();
    if (!el) return;
    if (!doneRef.current) {
      doneRef.current = true;
      if (navType !== 'POP' && !restoreByPath) return;
      const saved = restoreByPath ? readSaved(pathKey) : (readSaved(key) ?? readSaved(pathKey));
      if (!saved) return;
      pendingRef.current = { target: saved, until: Date.now() + HOLD_MS };
    }
    const pending = pendingRef.current;
    if (!pending) return;
    if (Date.now() > pending.until || attemptsRef.current >= MAX_ATTEMPTS) { pendingRef.current = null; return; }
    attemptsRef.current += 1;
    el.scrollTop = pending.target;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key, pathKey, navType, restoreByPath, ...deps]);
}
