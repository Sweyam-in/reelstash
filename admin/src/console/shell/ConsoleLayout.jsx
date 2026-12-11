import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppShell, MobileTabBar, useAppShell } from '@spatika/react';
import { ClipboardCheck, LibraryBig, Menu, Search, House } from 'lucide-react';
import { navEntryFor, workspaceFor, SHORTCUTS } from '../lib/navigation';
import { ConsoleSidebar } from './ConsoleSidebar';
import { ConsoleTopBar } from './ConsoleTopBar';
import { useSidebarCollapsed } from '../lib/sidebarState';
import { SideSections } from '../components/Layout';
import { CommandPalette } from './CommandPalette';
import { CrumbProvider, useCrumbValue } from './Breadcrumbs';
import { AdminErrorBoundary } from './AdminErrorBoundary';
import { WorkspaceChromeContext } from './workspace';


function PhoneNav({ onSearch, searchOpen }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const shell = useAppShell();
  const items = [
    { id: 'home', label: 'Home', icon: House, active: pathname === '/admin', onClick: () => navigate('/admin') },
    { id: 'review', label: 'Review', icon: ClipboardCheck, active: pathname.startsWith('/admin/review') || pathname.startsWith('/admin/duplicates'), onClick: () => navigate('/admin/review') },
    { id: 'library', label: 'Library', icon: LibraryBig, active: navEntryFor(pathname)?.parent?.id === 'library', onClick: () => navigate('/admin/videos') },
    { id: 'search', label: 'Search', icon: Search, active: searchOpen, onClick: onSearch },
    { id: 'menu', label: 'Menu', icon: Menu, active: shell?.mobileOpen, onClick: () => shell?.setMobileOpen(true) },
  ];
  return <MobileTabBar items={items} />;
}

const isTypingTarget = target => !!target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);

function DocumentTitle() {
  const { pathname } = useLocation();
  const crumb = useCrumbValue();
  const label = workspaceFor(pathname)?.label ?? navEntryFor(pathname)?.label ?? 'Home';
  useEffect(() => { document.title = `${crumb && pathname !== navEntryFor(pathname)?.path ? `${crumb} · ` : ''}${label} · ReelStash`; }, [label, crumb, pathname]);
  return null;
}

export function ConsoleLayout({ session, onSignOut, restricted = false, children }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [commandOpen, setCommandOpen] = useState(false);
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const chord = useRef(null);
  const workspace = workspaceFor(pathname)?.id;
  const [titleSlot, setTitleSlot] = useState(null);
  const [actionsSlot, setActionsSlot] = useState(null);
  const [navMeta, setNavMeta] = useState({});
  const chrome = useMemo(() => ({ titleSlot, actionsSlot, setNavMeta }), [titleSlot, actionsSlot]);

  // The shell scrolls inside its main panel, so a route change keeps the old offset.
  useEffect(() => {
    document.getElementById('spk-main')?.scrollTo?.({ top: 0, left: 0 });
    document.querySelector('.spk-app-main')?.scrollTo?.({ top: 0, left: 0 });
    window.scrollTo({ top: 0, left: 0 });
  }, [pathname]);


  // "g" then a letter jumps to a section; "/" opens search. ⌘K / Ctrl+K is handled by the top bar's search field.
  useEffect(() => {
    // Files and Arrivals keep their own keys.
    if (restricted || workspace) return undefined;
    const onKeyDown = event => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (chord.current !== null) {
        window.clearTimeout(chord.current);
        chord.current = null;
        const match = SHORTCUTS[key];
        if (match) { event.preventDefault(); navigate(match.path); }
        return;
      }
      if (key === 'g') chord.current = window.setTimeout(() => { chord.current = null; }, 1200);
      if (key === '/') { event.preventDefault(); setCommandOpen(true); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, restricted, workspace]);

  return <div className="console-page">
    <CrumbProvider>
      <DocumentTitle />
      <AppShell className="console-shell" density="compact" layout="inset" mobileNavBreakpoint="md" collapsed={collapsed} onCollapsedChange={setCollapsed}
        sidebar={<ConsoleSidebar session={session} meta={navMeta} />}
        topbar={<ConsoleTopBar session={session} onSignOut={onSignOut} restricted={restricted} onOpenCommand={() => setCommandOpen(true)} workspace={workspace} titleSlotRef={setTitleSlot} actionsSlotRef={setActionsSlot} />}
        mobileNav={restricted ? undefined : <PhoneNav onSearch={() => setCommandOpen(true)} searchOpen={commandOpen} />}>
        <div className="console-shell__content" data-workspace={workspace}>
          <WorkspaceChromeContext.Provider value={chrome}><AdminErrorBoundary resetKeys={[pathname]}><SideSections>{children}</SideSections></AdminErrorBoundary></WorkspaceChromeContext.Provider>
        </div>
      </AppShell>
      {!restricted && <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />}
    </CrumbProvider>
  </div>;
}
