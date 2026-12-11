import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, Bookmark, ChartNoAxesColumn, ChevronsUpDown, Clapperboard, Clock3, Film, Heart, House, LayoutGrid, ListVideo, Lock, LogOut, Moon, PanelLeft, Search, Settings, ShieldCheck, Sun, Check } from 'lucide-react';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Popover, PopoverContent, PopoverTrigger, cx } from '../ui';
import { useLibrary } from '../libraryContext';
import { LIBRARY_MODES } from '../libraryModes';
import { useAppLock } from '../components/AppLock';
import { useNotifications } from '../components/Notifications';
import SurpriseButton from '../components/SurpriseButton';
import { timeAgo } from '../pages/timeUtil';
import logo from '../assets/logo.svg';

// The media app's frame, as on the design board: a sidebar on wide screens (library switcher, Home,
// Browse, Reels, My stuff, account), a floating top bar with search, Browse's section pills, and a
// bottom tab bar on phones. Pages render inside <main>.

const initial = name => (name || 'U').trim().slice(0, 1).toUpperCase();

function Brand() {
  return <Link to="/" className="rs-brand" aria-label="ReelStash home">
    <img src={logo} alt="" className="rs-brand-mark" />
    <span className="rs-brand-name">ReelStash</span>
  </Link>;
}

// Picks the library the whole app browses.
export function LibrarySwitcher({ collapsed = false, className }) {
  const { libraries, library, select } = useLibrary();
  if (libraries.length < 2 || !library) return null;
  const label = l => `${LIBRARY_MODES.find(m => m.id === l.mode)?.label || ''}${l.locked ? ' · Locked' : ''}`;
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <button type="button" className={cx('rs-switcher', collapsed && 'is-collapsed', className)} aria-label={`Library: ${library.name}`}>
        <span className={cx('rs-switcher-mark', `is-${library.mode}`)} aria-hidden="true">{library.mode === 'private' ? <Lock size={15} /> : <Film size={15} />}</span>
        {!collapsed && <span className="rs-switcher-text"><small>Library</small><strong>{library.name}</strong></span>}
        {!collapsed && <ChevronsUpDown size={16} className="rs-switcher-chevron" aria-hidden="true" />}
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="rs-switcher-menu">
      <DropdownMenuLabel>Libraries</DropdownMenuLabel>
      {libraries.map(l => <DropdownMenuItem key={l.id} role="menuitemradio" aria-checked={l.id === library.id} onSelect={() => select(l.id)} className={l.id === library.id ? 'is-current' : undefined}>
        <span className={cx('rs-switcher-mark', `is-${l.mode}`)} aria-hidden="true">{l.mode === 'private' ? <Lock size={15} /> : <Film size={15} />}</span>
        <span className="rs-switcher-text"><strong>{l.name}</strong><small>{label(l)}</small></span>
        {l.id === library.id && <Check size={16} className="rs-switcher-check" aria-hidden="true" />}
      </DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}

const under = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`);

// "G then a letter" jumps, shown as hints in the sidebar.
function useGoShortcuts(targets) {
  const navigate = useNavigate();
  const latest = useRef(targets);
  latest.current = targets;
  useEffect(() => {
    let armedAt = 0;
    const onKey = event => {
      const el = document.activeElement;
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented || /input|textarea|select/i.test(el?.tagName || '') || el?.isContentEditable || document.querySelector('[aria-modal="true"]')) return;
      const key = event.key.toLowerCase();
      if (armedAt && Date.now() - armedAt < 1200 && latest.current[key]) { event.preventDefault(); armedAt = 0; navigate(latest.current[key]); return; }
      armedAt = key === 'g' ? Date.now() : 0;
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [navigate]);
}

function NavItem({ item, collapsed }) {
  const { pathname } = useLocation();
  const { label, path, Icon, sub, section, hint, match } = item;
  const active = match ? match(pathname) : path === '/' ? pathname === '/' : under(pathname, path);
  // A section label that opens its own page; with the sidebar collapsed it's an icon like the rest.
  if (section && !collapsed) return <Link to={path} className={cx('rs-nav-section', active && 'is-active')} aria-current={active ? 'page' : undefined}><span>{label}</span>{hint && <kbd aria-hidden="true">{hint}</kbd>}</Link>;
  return <Link to={path} className={cx('rs-nav-item', sub && 'is-sub', section && 'is-section', active && 'is-active')} aria-current={active ? 'page' : undefined} title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined}>
    <Icon size={19} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
    {!collapsed && <span className="rs-nav-label">{label}</span>}
    {!collapsed && hint && <kbd className="rs-nav-hint" aria-hidden="true">{hint}</kbd>}
  </Link>;
}

function Sidebar({ items, collapsed, onToggle, account }) {
  // Expanding from the logo swaps that button out, so focus moves on to the collapse button.
  const toggle = useRef(null);
  const expanding = useRef(false);
  useEffect(() => { if (!collapsed && expanding.current) { expanding.current = false; toggle.current?.focus(); } }, [collapsed]);
  return <nav className={cx('rs-sidebar', collapsed && 'is-collapsed')} aria-label="Main">
    <div className="rs-sidebar-head">
      {collapsed
        ? <button type="button" className="rs-brand rs-brand-expand" aria-label="Expand sidebar" title="Expand sidebar" onClick={() => { expanding.current = true; onToggle(); }}>
          <img src={logo} alt="" className="rs-brand-mark" />
          <PanelLeft size={18} className="rs-brand-reveal" aria-hidden="true" />
        </button>
        : <><Brand /><Button ref={toggle} variant="ghost" size="icon-sm" className="rs-sidebar-toggle" aria-label="Collapse sidebar" onClick={onToggle}><PanelLeft size={18} /></Button></>}
    </div>
    <div className="rs-sidebar-items">{items.map(item => <NavItem key={item.path} item={item} collapsed={collapsed} />)}</div>
    <div className="rs-sidebar-foot">
      <LibrarySwitcher collapsed={collapsed} />
      {account}
    </div>
  </nav>;
}

// Browse's directories, as pills in the top bar.
function BrowseTabs({ tabs }) {
  const { pathname } = useLocation();
  const strip = useRef(null);
  useEffect(() => { strip.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [pathname]);
  return <nav className="rs-browse-tabs" aria-label="Browse" ref={strip}>
    {tabs.map(([label, path]) => <Link key={path} to={path} className={cx('rs-browse-tab', pathname === path && 'is-active')} aria-current={pathname === path ? 'page' : undefined}>{label}</Link>)}
  </nav>;
}

function NotificationsButton({ recentItems, unseen, onMarkSeen, openLink }) {
  const notes = useNotifications();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('all');
  const location = useLocation();
  useEffect(() => { setOpen(false); }, [location.pathname]);
  const onOpenChange = next => { setOpen(next); if (next) { onMarkSeen?.(); notes.markRead(); } };
  const showNotes = tab === 'all';
  const count = notes.unread > 9 ? '9+' : notes.unread;
  return <Popover open={open} onOpenChange={onOpenChange}>
    <PopoverTrigger className="rs-icon-btn rs-bell" aria-label={notes.unread ? `Notifications, ${notes.unread} new` : 'Notifications'}>
      <Bell size={18} aria-hidden="true" />
      {notes.unread > 0 ? <span className="rs-bell-count">{count}</span> : unseen && <span className="rs-bell-dot" />}
    </PopoverTrigger>
    <PopoverContent align="end" className="rs-notifications" aria-label="Notifications">
      <div className="rs-notifications-head"><strong>Notifications</strong></div>
      <div className="rs-notifications-tabs" role="tablist" aria-label="Notification type">
        {[['all', 'All'], ['new', 'New titles']].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={cx('rs-chip-tab', tab === id && 'is-active')} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      <div className="rs-notifications-list">
        {showNotes && notes.items.slice(0, 6).map(note => <button type="button" key={note.id} className="rs-note" onClick={() => { setOpen(false); if (note.link) openLink(note.link); }}>
          <span className={cx('rs-note-icon', note.kind?.endsWith('.failed') && 'is-danger')}><Bell size={15} aria-hidden="true" /></span>
          <span className="rs-note-text"><strong>{note.title}</strong>{note.body && <small>{note.body}</small>}</span>
          <time className="rs-note-time">{timeAgo(note.createdAt)}</time>
        </button>)}
        {recentItems.map(item => <button type="button" key={`m${item.id}`} className="rs-note" onClick={() => { setOpen(false); openLink(`/library/${item.id}`); }}>
          <span className="rs-note-icon is-new"><Film size={15} aria-hidden="true" /></span>
          <span className="rs-note-text"><strong>{item.title}</strong><small>{item.followed ? `New · with ${(item.performers || [])[0] || 'someone you follow'}` : item.studioName ? `New · ${item.studioName}` : 'New in your library'}</small></span>
        </button>)}
        {(!showNotes || !notes.items.length) && !recentItems.length && <p className="rs-notifications-empty">Nothing new right now.</p>}
      </div>
    </PopoverContent>
  </Popover>;
}

function AccountMenu({ session, isAdmin, theme, onThemeChange, onSignOut, adminHref, variant = 'avatar', collapsed = false }) {
  const navigate = useNavigate();
  const appLock = useAppLock();
  const name = session?.displayName || session?.email || 'User';
  const light = theme === 'light';
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      {variant === 'row'
        ? <button type="button" className={cx('rs-profile', collapsed && 'is-collapsed')} aria-label={`Account: ${name}`}>
          <span className="rs-avatar" aria-hidden="true">{initial(name)}</span>
          {!collapsed && <span className="rs-profile-text"><strong>{name}</strong><small>{isAdmin ? 'Owner · Settings' : 'Settings'}</small></span>}
          {!collapsed && <ChevronsUpDown size={16} aria-hidden="true" />}
        </button>
        : <button type="button" className="rs-avatar-btn" aria-label={`Account: ${name}`}>{initial(name)}</button>}
    </DropdownMenuTrigger>
    <DropdownMenuContent align={variant === 'row' ? 'start' : 'end'} className="rs-account-menu">
      <div className="rs-account-head"><span className="rs-avatar" aria-hidden="true">{initial(name)}</span><span><strong>{name}</strong>{isAdmin && <small>Owner</small>}</span></div>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => navigate('/settings')}><Settings size={16} aria-hidden="true" /> Settings</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => navigate('/activity')}><LayoutGrid size={16} aria-hidden="true" /> Activity</DropdownMenuItem>
      {isAdmin && <DropdownMenuItem onSelect={() => window.location.assign(adminHref('/admin'))}><ShieldCheck size={16} aria-hidden="true" /> Admin console</DropdownMenuItem>}
      <DropdownMenuItem onSelect={() => onThemeChange(light ? 'dark' : 'light')}>{light ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />} {light ? 'Dark theme' : 'Light theme'}</DropdownMenuItem>
      {appLock?.hasPin && <DropdownMenuItem onSelect={() => appLock.lockNow()}><Lock size={16} aria-hidden="true" /> Lock now</DropdownMenuItem>}
      <DropdownMenuItem onSelect={() => appLock?.openSettings()}><Lock size={16} aria-hidden="true" /> PIN lock…</DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem className="is-danger" onSelect={onSignOut}><LogOut size={16} aria-hidden="true" /> Sign out</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}

// The header search box: typing searches live (after a short pause); ⌘K / Ctrl+K or "/" focus it.
function HeaderSearch({ placeholder }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState('');
  const input = useRef(null);
  const timer = useRef();
  useEffect(() => {
    if (location.pathname === '/search' && document.activeElement !== input.current) setQuery(new URLSearchParams(location.search).get('q') || '');
    if (location.pathname !== '/search' && document.activeElement !== input.current) setQuery('');
  }, [location.pathname, location.search]);
  useEffect(() => {
    const onKey = event => {
      const typing = /input|textarea|select/i.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
      if (((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') || (event.key === '/' && !typing)) { event.preventDefault(); input.current?.focus(); input.current?.select(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const go = (value, replace) => navigate(`/search${value.trim() ? `?q=${encodeURIComponent(value.trim())}` : ''}`, { replace });
  const onChange = value => {
    setQuery(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!value.trim() && location.pathname !== '/search') return;
      go(value, location.pathname === '/search');
    }, 250);
  };
  const mac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent || '');
  return <form className="rs-topsearch" role="search" onSubmit={event => { event.preventDefault(); clearTimeout(timer.current); go(query, location.pathname === '/search'); }}>
    <Search size={18} aria-hidden="true" />
    <input ref={input} aria-label="Search the library" placeholder={placeholder} value={query} onChange={event => onChange(event.target.value)} />
    <kbd aria-hidden="true">{mac ? '⌘K' : 'Ctrl K'}</kbd>
  </form>;
}

function TabBar({ tabs }) {
  return <nav className="rs-tabbar" aria-label="Main">
    {tabs.map(([label, path, Icon, match]) => <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => cx('rs-tabbar-item', (isActive || match?.()) && 'is-active')}>
      <span className="rs-tabbar-pill"><Icon size={22} aria-hidden="true" /></span><span>{label}</span>
    </NavLink>)}
  </nav>;
}

export default function AppFrame({ browse, back, backLabel, session, theme, onThemeChange, onSignOut, recent, openLink, adminHref, searchPlaceholder, children }) {
  const { terms } = useLibrary();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('reelstash-media-sidebar-collapsed') === 'true'; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem('reelstash-media-sidebar-collapsed', String(collapsed)); } catch { /* storage blocked */ } }, [collapsed]);
  const browsePath = browse[0][1];
  const inBrowse = path => browse.some(([, base]) => under(path, base));
  const onBrowseList = browse.some(([, path]) => path === pathname);
  const stuffPaths = ['/you', '/favorites', '/watch-later', '/playlists', '/activity'];
  const items = [
    { label: 'Home', path: '/', Icon: House, hint: 'G H' },
    { label: 'Browse', path: browsePath, Icon: LayoutGrid, hint: 'G B', match: inBrowse },
    { label: 'Reels', path: '/reels', Icon: Clapperboard, hint: 'G R' },
    { label: 'My stuff', path: '/you', Icon: Bookmark, hint: 'G M', section: true },
    { label: 'Favorites', path: '/favorites', Icon: Heart, sub: true },
    { label: 'Watch later', path: '/watch-later', Icon: Clock3, sub: true },
    { label: 'Playlists', path: '/playlists', Icon: ListVideo, sub: true },
    { label: 'Activity', path: '/activity', Icon: ChartNoAxesColumn, sub: true },
  ];
  useGoShortcuts({ h: '/', b: browsePath, r: '/reels', m: '/you' });
  const tabs = [
    ['Home', '/', House],
    ['Browse', browsePath, LayoutGrid, () => inBrowse(pathname)],
    ['Reels', '/reels', Clapperboard],
    ['My stuff', '/you', Bookmark, () => [...stuffPaths, '/settings'].some(p => under(pathname, p))],
  ];
  const account = { session, isAdmin: !!session?.isAdmin, theme, onThemeChange, onSignOut, adminHref };
  return <div className={cx('rs-frame', collapsed && 'is-collapsed', pathname === '/' && 'is-home', onBrowseList && 'is-browse', pathname === '/reels' && 'is-immersive')}>
    <a href="#rs-main" className="rs-skip">Skip to content</a>
    <Sidebar items={items} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} account={<AccountMenu {...account} variant="row" collapsed={collapsed} />} />
    <div className="rs-frame-main">
      <header className="rs-topbar">
        <Link to="/" className="rs-topbar-brand" aria-label="ReelStash home"><img src={logo} alt="" /></Link>
        <LibrarySwitcher className="rs-topbar-library" />
        {back && <Link className="rs-back" to={back} state={{ restoreScroll: true }} aria-label={`Back to ${backLabel}`} title={`Back to ${backLabel}`}><ArrowLeft size={18} aria-hidden="true" /><span>{backLabel}</span></Link>}
        {onBrowseList && <BrowseTabs tabs={browse} />}
        <HeaderSearch placeholder={searchPlaceholder || terms.searchPlaceholder} />
        <div className="rs-topbar-actions">
          <Link to="/search" className="rs-icon-btn rs-search-link" aria-label="Search"><Search size={19} aria-hidden="true" /></Link>
          <span className="rs-surprise"><SurpriseButton /></span>
          <NotificationsButton recentItems={recent.recentItems} unseen={recent.unseen} onMarkSeen={recent.markSeen} openLink={openLink} />
          <span className="rs-topbar-account"><AccountMenu {...account} /></span>
        </div>
      </header>
      <main id="rs-main" className="rs-main" tabIndex={-1}>{children}</main>
    </div>
    <TabBar tabs={tabs} />
  </div>;
}
