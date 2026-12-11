import React, { createContext, useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';

// How Files and Arrivals share the console shell: they draw their own top bar contents into the
// shell's slots, and may badge their sidebar entry while they are open.
export const WorkspaceChromeContext = createContext({ titleSlot: null, actionsSlot: null, setNavMeta: () => {} });

export function WorkspaceTopbar({ title, actions }) {
  const { titleSlot, actionsSlot } = useContext(WorkspaceChromeContext);
  return <>
    {titleSlot && createPortal(title, titleSlot)}
    {actionsSlot && createPortal(actions, actionsSlot)}
  </>;
}

export function useNavMeta(id, node, key) {
  const { setNavMeta } = useContext(WorkspaceChromeContext);
  useEffect(() => {
    setNavMeta(meta => ({ ...meta, [id]: node }));
    return () => setNavMeta(meta => ({ ...meta, [id]: undefined }));
  }, [id, key, setNavMeta]); // eslint-disable-line react-hooks/exhaustive-deps
}

const APP_PATH = /^\/(admin|files|downloads)(\/|$)/;

// The console is one app: a plain <a> to any of its pages routes in place instead of reloading.
export function InAppLinks() {
  const navigate = useNavigate();
  useEffect(() => {
    const onClick = event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest?.('a[href]');
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || !APP_PATH.test(url.pathname)) return;
      event.preventDefault();
      navigate(`${url.pathname}${url.search}${url.hash}`);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [navigate]);
  return null;
}
