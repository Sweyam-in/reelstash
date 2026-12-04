import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuTrigger, SearchTrigger, TopBar, useSpatikaTheme,
} from '@spatika/react';
import { Bell, CalendarClock, Download, Film, HardDrive, LibraryBig, Lock, LogOut, Moon, Plus, Sun, Puzzle, Tv, Upload, UserPlus, Webhook } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppLock } from '../../components/AppLock';
import { useNotifications } from '../../components/Notifications';
import { mediaHref } from '../../appLinks';
import { timeAgo } from '../lib/format';
import { navEntryFor } from '../lib/navigation';
import { useSignals } from '../lib/signals';
import { useRecentMedia } from '../../shell';
import { useOpenLink } from '../../workspaces';
import { UserAvatar } from '../components/Detail';
import { useCrumbValue } from './Breadcrumbs';

// Explicit label wins (e.g. "staging"); local dev builds are always tagged.
const ENV_LABEL = import.meta.env.VITE_ADMIN_ENV_LABEL || (import.meta.env.DEV ? 'development' : null);

// The console has the board's two modes. The kit's light themes both render as Light, its dark
// ones as Dark, so a saved older choice still lands on the right mode.
const DARK_THEMES = ['neelam', 'sandhya'];
function ThemeItems() {
  const { theme, setTheme } = useSpatikaTheme();
  const mode = DARK_THEMES.includes(theme) ? 'neelam' : 'usha';
  return <>
    <DropdownMenuLabel>Appearance</DropdownMenuLabel>
    <DropdownMenuRadioGroup value={mode} onValueChange={setTheme}>
      <DropdownMenuRadioItem value="usha"><Sun size={14} aria-hidden="true" />Light</DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="neelam"><Moon size={14} aria-hidden="true" />Dark</DropdownMenuRadioItem>
    </DropdownMenuRadioGroup>
  </>;
}

// One entry for making something new. Pages open their dialog from ?new=1 (?add=1 on Arrivals).
const ADD_ITEMS = [
  { group: 'Media', items: [
    { label: 'Torrent or magnet link', icon: Download, to: '/downloads?add=1' },
    { label: 'Upload files', icon: Upload, to: '/files' },
  ] },
  { group: 'Library', items: [
    { label: 'Library', icon: LibraryBig, to: '/admin/libraries?new=1' },
    { label: 'Storage location', icon: HardDrive, to: '/admin/storage?new=1' },
  ] },
  { group: 'People & automation', items: [
    { label: 'Person who signs in', icon: UserPlus, to: '/admin/users?new=1' },
    { label: 'Schedule', icon: CalendarClock, to: '/admin/automation?new=1' },
    { label: 'Webhook', icon: Webhook, to: '/admin/notifications?new=1' },
    { label: 'Plugin', icon: Puzzle, to: '/admin/plugins?new=1' },
  ] },
];

export function AddMenu() {
  const navigate = useNavigate();
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button type="button" variant="outline" leadingIcon={<Plus size={14} />} className="console-add">Add</Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="console-add-menu">
      {ADD_ITEMS.map((group, index) => <React.Fragment key={group.group}>
        {index > 0 && <DropdownMenuSeparator />}
        <DropdownMenuLabel>{group.group}</DropdownMenuLabel>
        {group.items.map(item => <DropdownMenuItem key={item.label} onSelect={() => navigate(item.to)}><item.icon size={14} aria-hidden="true" />{item.label}</DropdownMenuItem>)}
      </React.Fragment>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}

export function useHealthLine() {
  const { summary, healthError, healthLoading, health } = useSignals();
  const label = healthLoading && !health ? 'Checking…' : healthError && !health ? 'Status unavailable' : summary.label;
  return { label, tone: healthError && !health ? 'warn' : summary.tone };
}


function Notices({ openLink }) {
  const notes = useNotifications();
  const { recentItems, unseen, markSeen } = useRecentMedia();
  return <DropdownMenu onOpenChange={open => { if (open) { markSeen(); notes.markRead(); } }}>
    <DropdownMenuTrigger asChild>
      <Button type="button" variant="ghost" size="icon" aria-label={notes.unread > 0 ? `Notifications, ${notes.unread} unread` : 'Notifications'} className="console-bell">
        <Bell size={16} />{(notes.unread > 0 || unseen) && <span className="console-bell__dot" aria-hidden="true" />}
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="console-notices">
      <DropdownMenuLabel>Notifications</DropdownMenuLabel>
      {notes.items.length === 0 && <DropdownMenuItem disabled>Nothing new</DropdownMenuItem>}
      {notes.items.slice(0, 6).map(note => <DropdownMenuItem key={note.id} onSelect={() => note.link && openLink(note.link)}>
        <span className="console-notice"><strong>{note.title}</strong><small>{[note.body, timeAgo(note.createdAt)].filter(Boolean).join(' · ')}</small></span>
      </DropdownMenuItem>)}
      {recentItems.length > 0 && <>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Recently added</DropdownMenuLabel>
        {recentItems.map(item => <DropdownMenuItem key={item.id} onSelect={() => openLink(`/library/${item.id}`)}>
          <Film size={14} aria-hidden="true" /><span className="console-notice"><strong>{item.title}</strong><small>{item.studioName || 'Library'}</small></span>
        </DropdownMenuItem>)}
      </>}
    </DropdownMenuContent>
  </DropdownMenu>;
}

export function ConsoleTopBar({ session, onSignOut, onOpenCommand, restricted = false, workspace, titleSlotRef, actionsSlotRef }) {
  const { pathname } = useLocation();
  const appLock = useAppLock();
  const openLink = useOpenLink();
  const entry = navEntryFor(pathname);
  const crumb = useCrumbValue();
  const name = (session?.displayName || '').trim() || (session?.email || session?.username || 'Admin').split('@')[0];
  const parent = entry?.parent;
  const isDetail = !!entry && pathname !== entry.path && pathname !== '/admin';
  // "Metadata / People", or "Storage / Disks / Archive" for a detail page.
  const trail = [];
  if (entry && parent && parent !== entry && parent.tabs) trail.push({ label: parent.label, to: parent.path });
  const pageLabel = entry?.label ?? 'Dashboard';

  return <TopBar className={workspace ? 'console-topbar console-topbar--workspace' : 'console-topbar'}
    title={workspace ? <div key={workspace} ref={titleSlotRef} className="console-topbar__slot" /> : <nav aria-label="Breadcrumb" className="console-topbar__crumbs">
      {trail.map(t => <React.Fragment key={t.to}><Link to={t.to} className="console-topbar__crumb">{t.label}</Link><span className="console-topbar__sep" aria-hidden="true">/</span></React.Fragment>)}
      {isDetail ? <>
        <Link to={entry.path} className="console-topbar__crumb">{pageLabel}</Link>
        <span className="console-topbar__sep" aria-hidden="true">/</span>
        <span className="console-topbar__page" aria-current="page">{crumb ?? '…'}</span>
      </> : <span className="console-topbar__page" aria-current="page">{pageLabel}</span>}
      {ENV_LABEL && <span className="console-env-tag" data-env={ENV_LABEL.toLowerCase()}>{ENV_LABEL.charAt(0).toUpperCase() + ENV_LABEL.slice(1)}</span>}
    </nav>}
    actions={<div className="console-topbar__actions">
      {workspace && <div key={workspace} ref={actionsSlotRef} className="console-topbar__slot" />}
      {!restricted && !workspace && <AddMenu />}
      {!restricted && <Notices openLink={openLink} />}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" className="console-topbar__profile" aria-label="Account menu">
            <UserAvatar name={name} email={session?.email} size={28} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel className="console-profile-menu__head"><span className="console-profile-menu__name">{name}</span>{session?.email && <span className="console-profile-menu__email">{session.email}</span>}{session?.isAdmin && <span className="console-profile-menu__email">Administrator</span>}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => window.location.assign(mediaHref('/'))}><Tv size={14} />Open ReelStash</DropdownMenuItem>
          {appLock?.hasPin && <DropdownMenuItem onSelect={() => appLock.lockNow()}><Lock size={14} />Lock now</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => appLock?.openSettings()}><Lock size={14} />PIN lock…</DropdownMenuItem>
          <DropdownMenuSeparator />
          <ThemeItems />
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onSignOut}><LogOut size={14} />Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>}>
    {!restricted && <SearchTrigger hotkey onOpen={onOpenCommand} placeholder="Search titles, people, torrents, actions" className="console-topbar__search" />}
  </TopBar>;
}
