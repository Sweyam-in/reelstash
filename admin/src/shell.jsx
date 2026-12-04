import React, { useEffect, useState } from 'react';
import { SpatikaThemeProvider } from '@spatika/react';
import { getMediaItems, getSession, logout } from './api';
import { loadAppUrls } from './appLinks';
import Login from './pages/Login';
import { useAppLock } from './components/AppLock';

// Sign-in gate and the recently added list used by the console shell.

export function useRecentMedia() {
  const [recentItems, setRecentItems] = useState([]);
  const [seenItemId, setSeenItemId] = useState(() => Number(localStorage.getItem('reelstash-seen-media-id') || 0));
  useEffect(() => { getMediaItems({ limit: 5 }).then(result => setRecentItems(result.items || [])).catch(() => {}); }, []);
  const markSeen = () => {
    if (!recentItems.length) return;
    const latest = Math.max(...recentItems.map(item => Number(item.id)));
    setSeenItemId(latest);
    localStorage.setItem('reelstash-seen-media-id', String(latest));
  };
  return { recentItems, unseen: recentItems.some(item => Number(item.id) > seenItemId), markSeen };
}

// Checks the session (and learns where the partner app lives) before rendering the app;
// shows the sign-in screen when there's no session. children is called with (session, signOut).
export function AuthGate({ appName, logo, children }) {
  const [session, setSession] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const appLock = useAppLock();
  const refreshAppLock = appLock.refresh;
  useEffect(() => {
    let active = true;
    Promise.all([getSession().then(result => { if (active) setSession(result); }), loadAppUrls()])
      .finally(() => { if (active) setAuthChecked(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => { if (session?.id) refreshAppLock(); }, [session?.id, refreshAppLock]);

  if (!authChecked) return <div className="auth-loading">Loading {appName}…</div>;
  if (!session?.id) return <SpatikaThemeProvider theme="neelam" syncDocument={false} className="rs-media-theme"><Login appName={appName} logo={logo} onLoginSuccess={() => getSession().then(setSession)} /></SpatikaThemeProvider>;
  return children(session, () => logout().finally(() => setSession(null)));
}

