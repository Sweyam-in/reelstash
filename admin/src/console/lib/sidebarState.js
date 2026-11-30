import { useEffect, useState } from 'react';

// Admin, Files and Downloads are separate pages on one origin; the sidebar's collapsed state is
// shared through localStorage so moving between them keeps it.
const COLLAPSED_KEY = 'reelstash-admin-sidebar-collapsed';

export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem(COLLAPSED_KEY) === '1'; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0'); } catch { /* convenience only */ } }, [collapsed]);
  return [collapsed, setCollapsed];
}
