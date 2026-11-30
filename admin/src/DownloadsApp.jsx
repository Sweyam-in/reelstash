import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Gauge, Plus, Turtle } from 'lucide-react';
import { AppShell, Button, SpatikaThemeProvider, Toaster, TopBar, useToast } from '@spatika/react';
import { ConsoleSidebar } from './console/shell/ConsoleSidebar';
import { SignalsProvider } from './console/lib/signals';
import { useSidebarCollapsed } from './console/lib/sidebarState';
import { getDownloads, toggleAltSpeed } from './api';
import { AppLockProvider } from './components/AppLock';
import { NotificationsProvider } from './components/Notifications';
import { AuthGate, HeaderActions, ScrollReset, useRecentMedia } from './shell';
import { OPEN_LIBRARY, useOpenLink, useStoredTheme } from './workspaces';
import { FILTERS, filterCounts, formatRate, torrentTags } from './downloadsModel';
import { DownloadsContext } from './pages/downloads/context';
import TorrentsPage from './pages/downloads/TorrentsPage';
import AddTorrentDialog from './pages/downloads/AddTorrentDialog';
import CategoryDialog from './pages/downloads/CategoryDialog';
import MoveRulesPage from './pages/downloads/MoveRulesPage';
import HistoryPage from './pages/downloads/HistoryPage';
import SettingsPage from './pages/downloads/SettingsPage';
import downloadsLogo from './assets/logo-downloads.svg';

// ReelStash Downloads: qBittorrent, managed from ReelStash (downloads.html), deployed beside
// Admin and Files — see workspaces.jsx. Admins only; the server talks to qBittorrent.


// The live torrent list: refreshed every 2 seconds while the tab is visible, every 15 in the
// background (the server itself only polls qBittorrent quickly while someone is looking).
function useDownloadsFeed() {
  const [snap, setSnap] = useState(null);
  const [error, setError] = useState('');
  const timer = useRef(null);
  const reload = useCallback(() => getDownloads().then(res => { setSnap(res); setError(''); return res; }).catch(err => { setError(err.message); }), []);
  useEffect(() => {
    let live = true;
    const tick = async () => {
      if (!live) return;
      await reload();
      if (live) timer.current = setTimeout(tick, document.visibilityState === 'visible' ? 2000 : 15000);
    };
    tick();
    const wake = () => { if (document.visibilityState === 'visible') { clearTimeout(timer.current); tick(); } };
    document.addEventListener('visibilitychange', wake);
    return () => { live = false; clearTimeout(timer.current); document.removeEventListener('visibilitychange', wake); };
  }, [reload]);
  return { snap, error, reload };
}


const CATEGORY_COLORS = ['#8EE3CF', '#88B8E8', '#E8C07A', '#C098D0', '#E8928D', '#7EC8A4'];
const PAGE_TITLE = { '/downloads/rules': 'Arrivals · Move rules', '/downloads/history': 'Arrivals · History', '/downloads/settings': 'Arrivals · Settings' };

function DownloadsShell({ session, onSignOut }) {
  const location = useLocation();
  const [params] = useSearchParams();
  const openLink = useOpenLink('/downloads');
  const { toast } = useToast();
  const [theme, setTheme] = useStoredTheme('reelstash-downloads-theme', 'mukta');
  const { recentItems, unseen, markSeen } = useRecentMedia();
  const feed = useDownloadsFeed();
  const [adding, setAdding] = useState(() => new URLSearchParams(window.location.search).get('add') === '1');
  const [categoryDialog, setCategoryDialog] = useState(null); // null closed, { category } to edit, {} to add
  const [altBusy, setAltBusy] = useState(false);

  const torrents = useMemo(() => feed.snap?.torrents || [], [feed.snap]);
  const counts = useMemo(() => filterCounts(torrents), [torrents]);
  const categoryCounts = useMemo(() => {
    const out = { '-': 0 };
    for (const t of torrents) out[t.category || '-'] = (out[t.category || '-'] || 0) + 1;
    return out;
  }, [torrents]);
  const tagCounts = useMemo(() => {
    const out = {};
    for (const t of torrents) for (const tag of torrentTags(t)) out[tag] = (out[tag] || 0) + 1;
    return out;
  }, [torrents]);

  const onList = location.pathname === '/downloads' || location.pathname === '/downloads/';
  const filter = onList ? params.get('filter') || (params.get('category') == null && params.get('tag') == null ? 'all' : '') : '';
  const category = onList ? params.get('category') : null;
  const tag = onList ? params.get('tag') : null;

  async function flipAlt() {
    setAltBusy(true);
    try { await toggleAltSpeed(); await feed.reload(); }
    catch (err) { toast({ title: 'Could not switch speed limits', description: err.message, tone: 'danger' }); }
    finally { setAltBusy(false); }
  }

  const connected = !!feed.snap?.connected;
  // Arrivals sits in the shared ReelStash sidebar; its filters, categories and tags are the second column.
  const [sidebarCollapsed, setSidebarCollapsed] = useSidebarCollapsed();
  const sidebar = <ConsoleSidebar session={session} current="downloads"
    meta={{ arrivals: counts.downloading ? <span className="console-nav-count" data-tone="accent" aria-label={`${counts.downloading} downloading`}>{counts.downloading} ↓</span> : null }} />;
  // The board's filter column: state, categories and tags, inside the page beside the list.
  const filterColumn = <nav className="booth-filters" aria-label="Filter arrivals">
    <span className="booth-cap booth-filters__cap">State</span>
    {FILTERS.map(f => <Link key={f.id} className="booth-ri" aria-current={filter === f.id ? 'page' : undefined} to={f.id === 'all' ? '/downloads' : `/downloads?filter=${f.id}`}>{f.label}<span className="booth-ri__ct">{counts[f.id] || ''}</span></Link>)}
    <span className="booth-cap booth-filters__cap booth-filters__cap--gap">Categories <button type="button" className="booth-filters__add" aria-label="Add category" disabled={!connected} onClick={() => setCategoryDialog({})}>+</button></span>
    <Link className="booth-ri" aria-current={category === '-' ? 'page' : undefined} to="/downloads?category=-"><span className="booth-swatch" style={{ background: '#5B7570' }} />Uncategorized<span className="booth-ri__ct">{categoryCounts['-'] || ''}</span></Link>
    {(feed.snap?.categories || []).map((c, i) => <Link key={c.name} className="booth-ri" aria-current={category === c.name ? 'page' : undefined} to={`/downloads?category=${encodeURIComponent(c.name)}`}><span className="booth-swatch" style={{ background: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} />{c.name}<span className="booth-ri__ct">{categoryCounts[c.name] || ''}</span></Link>)}
    {(feed.snap?.tags || []).length > 0 && <span className="booth-cap booth-filters__cap booth-filters__cap--gap">Tags</span>}
    {(feed.snap?.tags || []).map(t => <Link key={t} className="booth-ri" aria-current={tag === t ? 'page' : undefined} to={`/downloads?tag=${encodeURIComponent(t)}`}>{t}<span className="booth-ri__ct">{tagCounts[t] || ''}</span></Link>)}
  </nav>;

  const section = location.pathname.replace(/\/$/, '');
  const tabs = [
    { label: 'In progress', to: '/downloads?filter=progress', on: onList && filter === 'progress', count: counts.progress },
    { label: 'Seeding', to: '/downloads?filter=seeding', on: onList && filter === 'seeding', count: counts.seeding },
    { label: 'All', to: '/downloads', on: onList && filter !== 'progress' && filter !== 'seeding', count: counts.all },
    { label: 'Done', to: '/downloads/history', on: section === '/downloads/history' },
    { label: 'Rules', to: '/downloads/rules', on: section === '/downloads/rules', count: feed.snap?.autoMove ? 'On' : null },
    { label: 'Settings', to: '/downloads/settings', on: section === '/downloads/settings' },
  ];
  const crumb = PAGE_TITLE[section]?.replace('Arrivals · ', '') || null;
  const alt = !!feed.snap?.server?.use_alt_speed_limits;

  return <DownloadsContext.Provider value={{ ...feed, torrents, openCategory: category => setCategoryDialog({ category }) }}>
    <SpatikaThemeProvider theme={theme} syncDocument={false} className="rs-media-theme rs-downloads-app">
      <AppShell collapsed={sidebarCollapsed} onCollapsedChange={setSidebarCollapsed} sidebar={sidebar} topbar={<TopBar className="console-topbar rs-dl-topbar" title={<nav aria-label="Breadcrumb" className="console-topbar__crumbs">
        {crumb ? <><Link to="/downloads" className="console-topbar__crumb">Arrivals</Link><span className="console-topbar__sep" aria-hidden="true">›</span><span className="console-topbar__page" aria-current="page">{crumb}</span></> : <span className="console-topbar__page" aria-current="page">Arrivals</span>}
        {feed.snap && !connected && <span className="booth-chip" data-tone="crit" title={feed.snap.error || ''}><AlertTriangle size={12} /> {feed.snap.configured ? 'qBittorrent unreachable' : 'Not set up'}</span>}
      </nav>} actions={<div className="console-topbar__actions">
        {connected && <span className="booth-speeds console-num" aria-label="Transfer speed">
          <span className="booth-speeds__down" aria-hidden="true">↓</span><b title="Download">{formatRate(feed.snap.server?.dl_info_speed)}</b>
          <span className="booth-speeds__up" aria-hidden="true">↑</span><b title="Upload">{formatRate(feed.snap.server?.up_info_speed)}</b>
        </span>}
        {connected && <Button size="sm" variant="outline" aria-pressed={alt} className={alt ? 'booth-on' : undefined} disabled={altBusy} onClick={flipAlt} title={alt ? 'Alternative speed limits are on' : 'Use alternative speed limits'}><Turtle size={14} /> Slow mode</Button>}
        <Button variant="outline" disabled={!connected} onClick={() => setAdding(true)}><Plus size={14} /> Add</Button>
        <HeaderActions
          theme={theme} onThemeChange={setTheme}
          recentItems={recentItems} unseen={unseen} onMarkSeen={markSeen}
          session={session} onSignOut={onSignOut} openLink={openLink}
          accountItems={OPEN_LIBRARY}
        />
      </div>} />} density="compact" layout="inset"><div className="rs-media-surface console-shell__content booth-ws">
        <div className="console-stack">
          <header className="console-page-header">
            <div className="console-page-header__copy"><h1 className="console-page-header__title">Arrivals</h1><p className="console-page-header__subtitle">Each download from magnet link to playable title: downloading, moved by a rule, scanned into a library, matched.</p></div>
            <div className="console-page-header__actions"><Button disabled={!connected} onClick={() => setAdding(true)}>Add torrents</Button></div>
          </header>
          <nav className="console-segmented-tabs console-segmented-tabs--page" aria-label="Arrivals sections">
            {tabs.map(t => <Link key={t.label} to={t.to} aria-current={t.on ? 'page' : undefined}>{t.label}{t.count != null && t.count !== 0 && <span className="console-segmented-tabs__count">{t.count}</span>}</Link>)}
          </nav>
          {onList ? <div className="booth-arrivals">{filterColumn}<div className="booth-col rs-dl-surface">
            <Routes><Route path="/downloads" element={<TorrentsPage filter={filter || 'all'} category={category ?? ''} tag={tag ?? ''} onAdd={() => setAdding(true)} />} /></Routes>
          </div></div>
            : <div className="rs-dl-surface"><Routes>
              <Route path="/downloads/rules" element={<MoveRulesPage />} />
              <Route path="/downloads/history" element={<HistoryPage />} />
              <Route path="/downloads/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/downloads" replace />} />
            </Routes></div>}
        </div>
      </div></AppShell>
      <AddTorrentDialog open={adding} onClose={() => setAdding(false)} categories={feed.snap?.categories || []} onAdded={feed.reload} />
      <CategoryDialog open={!!categoryDialog} category={categoryDialog?.category} onClose={() => setCategoryDialog(null)} onSaved={feed.reload} />
    </SpatikaThemeProvider>
  </DownloadsContext.Provider>;
}

function AdminsOnly({ onSignOut }) {
  return <SpatikaThemeProvider theme="mukta" syncDocument={false} className="rs-media-theme">
    <div className="rs-file-empty rs-dl-gate">
      <Gauge size={32} />
      <h2>Downloads is for admins</h2>
      <p>Ask an admin if you need something downloaded.</p>
      <Button variant="secondary" onClick={onSignOut}>Sign out</Button>
    </div>
  </SpatikaThemeProvider>;
}

export default function DownloadsApp() {
  return <SpatikaThemeProvider defaultTheme="mukta" storageKey="reelstash-theme"><Toaster position="top-right"><BrowserRouter><ScrollReset /><AppLockProvider>
    <AuthGate appName="ReelStash Downloads" logo={downloadsLogo}>{(session, signOut) => session.isAdmin
      ? <NotificationsProvider enabled><SignalsProvider><DownloadsShell session={session} onSignOut={signOut} /></SignalsProvider></NotificationsProvider>
      : <AdminsOnly onSignOut={signOut} />}
    </AuthGate>
  </AppLockProvider></BrowserRouter></Toaster></SpatikaThemeProvider>;
}
