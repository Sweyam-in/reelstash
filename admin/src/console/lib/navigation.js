import {
  Activity, ChartColumn, ClipboardCheck, Download, FolderOpen, HardDrive, House, LibraryBig, Settings, UserCog,
} from 'lucide-react';

// One navigation model for the sidebar, the phone tab bar, the ⌘K palette, breadcrumbs, page titles,
// section tabs and the "g then letter" shortcuts. Places are named for what an administrator comes
// to do, not for the subsystem behind them (see admin/docs/REDESIGN.md, v2).
//
// An item with `tabs` is one sidebar entry whose sibling views the shell shows as section tabs;
// every tab is still a route of its own and a palette entry, so every v1 URL keeps working.
// Arrivals (/downloads) and Files (/files) are workspaces: they route their own sub-pages and bring
// their own top bar contents (`workspace`).
//
// The backend has a single admin gate (requireAdmin), so every admin entry needs an admin.
// `everyone: true` marks the places a signed-in non-admin may also open.

export const NAV_GROUPS = [
  {
    id: 'main', title: '',
    items: [
      { id: 'dashboard', label: 'Home', path: '/admin', icon: House, shortcut: 'd', keywords: ['dashboard', 'inbox', 'overview', 'status', 'attention'] },
      { id: 'insights', label: 'Insights', path: '/admin/insights', icon: ChartColumn, shortcut: 'y', keywords: ['analytics', 'usage', 'watch time', 'streams', 'viewers', 'growth'] },
      {
        id: 'review', label: 'Review', path: '/admin/review', icon: ClipboardCheck, shortcut: 'r', keywords: ['matches', 'suggestions', 'confirm', 'queue'],
        // The lanes on Review are its sections (as on the board), so no tab row is drawn.
        hideTabs: true,
        tabs: [
          { id: 'review-queue', label: 'Matches', path: '/admin/review', keywords: ['quick wins', 'batches', 'filename'] },
          { id: 'duplicates', label: 'Duplicate files', path: '/admin/duplicates', shortcut: 'x', keywords: ['identical', 'copies', 'hash', 'space'] },
        ],
      },
      {
        id: 'library', label: 'Library', path: '/admin/videos', icon: LibraryBig, shortcut: 'v', keywords: ['catalog', 'metadata'],
        // As on the board, Library pages open on their tab row: the title is for screen readers only.
        bareHeader: true,
        tabs: [
          { id: 'videos', label: 'Titles', path: '/admin/videos', keywords: ['videos', 'media', 'files', 'match'] },
          { id: 'performers', label: 'People', path: '/admin/metadata/performers', shortcut: 'm', keywords: ['performers', 'actors', 'cast', 'sync'] },
          { id: 'studios', label: 'Studios', path: '/admin/metadata/studios', keywords: ['logos', 'sync'] },
          { id: 'series', label: 'Collections', path: '/admin/metadata/series', keywords: ['series', 'shows'] },
          { id: 'categories', label: 'Genres & tags', path: '/admin/metadata/categories', keywords: ['categories', 'genres', 'tags'] },
          { id: 'libraries', label: 'Libraries', path: '/admin/libraries', shortcut: 'l', keywords: ['folders', 'mode', 'access', 'providers'] },
        ],
      },
      { id: 'arrivals', label: 'Arrivals', path: '/downloads', workspace: true, icon: Download, keywords: ['downloads', 'torrents', 'qbittorrent'] },
      { id: 'files', label: 'Files', path: '/files', workspace: true, icon: FolderOpen, everyone: true, keywords: ['browse', 'upload', 'move', 'nfo'] },
    ],
  },
  {
    id: 'manage', title: 'Manage',
    items: [
      {
        id: 'storage', label: 'Storage', path: '/admin/storage', icon: HardDrive, shortcut: 's', keywords: ['disks', 'mount', 'capacity', 'scan'],
        tabs: [
          { id: 'disks', label: 'Disks', path: '/admin/storage', keywords: ['mount', 'capacity', 'scan', 'locations'] },
          { id: 'scan-rules', label: 'Scan rules', path: '/admin/scan-rules', shortcut: 'e', keywords: ['exclude', 'ignore', 'skip'] },
          { id: 'rules', label: 'Organize', path: '/admin/organizer', shortcut: 'o', keywords: ['organizer', 'move', 'folders', 'rules', 'cleanup'] },
          { id: 'rename', label: 'Rename', path: '/admin/rename', shortcut: 'f', keywords: ['filenames', 'template', 'apply'] },
          { id: 'dvds', label: 'DVDs', path: '/admin/dvds', shortcut: 'c', keywords: ['dvd', 'video_ts', 'vob', 'convert', 'mp4'] },
          { id: 'housekeeping', label: 'Free up space', path: '/admin/housekeeping', shortcut: 'h', keywords: ['housekeeping', 'cleanup', 'orphans', 'cache', 'trash'] },
        ],
      },
      {
        id: 'activity', label: 'Activity', path: '/admin/activity', icon: Activity, shortcut: 'j', keywords: ['history', 'timeline'],
        tabs: [
          { id: 'timeline', label: 'Timeline', path: '/admin/activity', keywords: ['history', 'what happened'] },
          { id: 'jobs', label: 'Jobs', path: '/admin/jobs', keywords: ['background', 'tasks', 'scan', 'queue', 'failed'] },
          { id: 'schedules', label: 'Schedules & watching', path: '/admin/automation', shortcut: 'a', keywords: ['automation', 'cron', 'watch'] },
          { id: 'audit', label: 'Changes', path: '/admin/audit', shortcut: 't', keywords: ['audit log', 'who did', 'reason'] },
        ],
      },
      { id: 'users', label: 'People & access', path: '/admin/users', icon: UserCog, shortcut: 'u', keywords: ['users', 'accounts', 'roles', 'password', 'sign-in'] },
      {
        id: 'settings', label: 'Settings', path: '/admin/metadata/providers', icon: Settings, shortcut: 'p', keywords: ['configuration'],
        // On the board, Settings lists its sections in a side column instead of tabs.
        sideTabs: true,
        tabs: [
          { id: 'providers', label: 'Connections', path: '/admin/metadata/providers', keywords: ['providers', 'tmdb', 'api key', 'subtitles', 'matching'] },
          { id: 'plugins', label: 'Plugins', path: '/admin/plugins', shortcut: 'g', keywords: ['bundles', 'auth', 'sso', 'catalog'] },
          { id: 'notifications', label: 'Notifications', path: '/admin/notifications', shortcut: 'n', keywords: ['webhooks', 'alerts'] },
          { id: 'appearance', label: 'Appearance', path: '/admin/appearance', shortcut: 'b', keywords: ['theme', 'color', 'accent'] },
          { id: 'system', label: 'System status', path: '/admin/system', shortcut: 'i', keywords: ['health', 'database', 'tools', 'uptime', 'ffmpeg'] },
        ],
      },
    ],
  },
];

// A hidden entry: reachable from Home and ⌘K, but not worth a permanent sidebar slot.
export const HIDDEN_PAGES = [
  { id: 'setup', label: 'Setup guide', path: '/admin/setup', group: 'Home', keywords: ['wizard', 'first run', 'get started', 'add disk'] },
];


const isAdminPath = item => !item.workspace;

// Flat list of every admin route: each item, each tab, and hidden pages. Workspace links are not routes here.
export const NAV_ENTRIES = [
  ...NAV_GROUPS.flatMap(group => group.items.filter(isAdminPath).flatMap(item => (item.tabs
    ? item.tabs.map(tab => ({ ...tab, icon: tab.icon || item.icon, parent: item, group: item.label, groupId: group.id }))
    : [{ ...item, parent: item, group: group.title || item.label, groupId: group.id }]))),
  ...HIDDEN_PAGES.map(page => ({ ...page, parent: NAV_GROUPS[0].items[0], icon: House, groupId: 'main' })),
];

// The Files and Downloads workspaces, for the palette and the + Add menu.
export const WORKSPACE_LINKS = NAV_GROUPS.flatMap(group => group.items.filter(item => item.workspace));

export const workspaceFor = pathname => WORKSPACE_LINKS.find(item => pathname === item.path || pathname.startsWith(`${item.path}/`)) || null;

export function can(session, entry) {
  if (entry?.everyone) return !!session;
  return !!session?.isAdmin && (!entry?.requires || entry.requires === 'admin');
}

// Groups with only the items this session may open; empty groups are dropped.
export const visibleNavGroups = session => NAV_GROUPS
  .map(group => ({ ...group, items: group.items.filter(item => can(session, item)) }))
  .filter(group => group.items.length);

// The most specific entry whose path matches: /admin/storage/3 belongs to Storage › Disks.
export function navEntryFor(pathname) {
  let best = null;
  for (const entry of NAV_ENTRIES) {
    const match = pathname === entry.path || (entry.path !== '/admin' && pathname.startsWith(`${entry.path}/`));
    if (match && (!best || entry.path.length > best.path.length)) best = entry;
  }
  return best;
}

// Shortcut chords for `g <letter>`. Tab shortcuts go to the tab's own path.
// A place with tabs has its own letter too (g v → Library), which goes to its first view.
const PLACE_SHORTCUTS = NAV_GROUPS.flatMap(group => group.items.filter(item => item.shortcut && item.tabs && !item.workspace))
  .map(item => ({ ...item, parent: item }));
export const SHORTCUTS = [...PLACE_SHORTCUTS, ...NAV_ENTRIES].filter(entry => entry.shortcut).reduce((map, entry) => {
  if (!map[entry.shortcut]) map[entry.shortcut] = entry;
  return map;
}, {});

// The sibling views of one sidebar entry (Storage › Disks, Scan rules, …).
export const tabsOf = parentId => NAV_ENTRIES.filter(entry => entry.parent.id === parentId);
