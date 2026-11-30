import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV_ENTRIES, NAV_GROUPS, SHORTCUTS, WORKSPACE_LINKS, navEntryFor, tabsOf, can, visibleNavGroups } from './navigation.js';

test('every g-chord letter belongs to one page', () => {
  const seen = new Map();
  const places = NAV_GROUPS.flatMap(g => g.items).filter(i => i.shortcut && i.tabs);
  for (const entry of [...places, ...NAV_ENTRIES].filter(e => e.shortcut)) {
    assert.ok(!seen.has(entry.shortcut), `"${entry.shortcut}" is used by ${seen.get(entry.shortcut)} and ${entry.label}`);
    seen.set(entry.shortcut, entry.label);
  }
  assert.equal(Object.keys(SHORTCUTS).length, seen.size);
  assert.equal(SHORTCUTS.j.path, '/admin/activity');
  assert.equal(SHORTCUTS.v.path, '/admin/videos');
});

test('paths are unique and live under /admin', () => {
  const paths = NAV_ENTRIES.map(e => e.path);
  assert.equal(new Set(paths).size, paths.length);
  assert.ok(paths.every(p => p === '/admin' || p.startsWith('/admin/')));
});

test('a detail page resolves to its list entry, and a tab to its own label', () => {
  assert.equal(navEntryFor('/admin/users/42').id, 'users');
  assert.equal(navEntryFor('/admin/storage/3').label, 'Disks');
  assert.equal(navEntryFor('/admin/scan-rules').label, 'Scan rules');
  assert.equal(navEntryFor('/admin/scan-rules').parent.id, 'storage');
  assert.equal(navEntryFor('/admin').id, 'dashboard');
  assert.equal(navEntryFor('/admin/metadata/providers').id, 'providers');
  assert.equal(navEntryFor('/admin/metadata/providers').parent.id, 'settings');
  assert.equal(navEntryFor('/admin/insights').label, 'Insights');
});

test('sibling tabs of one sidebar entry are found', () => {
  assert.deepEqual(tabsOf('library').map(t => t.label), ['Titles', 'People', 'Studios', 'Collections', 'Genres & tags', 'Libraries']);
  assert.deepEqual(tabsOf('storage').map(t => t.path), ['/admin/storage', '/admin/scan-rules', '/admin/organizer', '/admin/rename', '/admin/dvds', '/admin/housekeeping']);
  assert.deepEqual(tabsOf('activity').map(t => t.path), ['/admin/activity', '/admin/jobs', '/admin/automation', '/admin/audit']);
});

test('every v1 page keeps its address', () => {
  const v1 = ['/admin', '/admin/libraries', '/admin/videos', '/admin/review', '/admin/duplicates', '/admin/metadata/performers', '/admin/metadata/studios', '/admin/metadata/series', '/admin/metadata/categories', '/admin/metadata/providers', '/admin/storage', '/admin/scan-rules', '/admin/organizer', '/admin/rename', '/admin/dvds', '/admin/jobs', '/admin/automation', '/admin/housekeeping', '/admin/system', '/admin/users', '/admin/audit', '/admin/plugins', '/admin/notifications', '/admin/appearance', '/admin/setup'];
  const paths = new Set(NAV_ENTRIES.map(e => e.path));
  for (const path of v1) assert.ok(paths.has(path), `${path} has no entry`);
});

test('the sidebar is a short list of places', () => {
  assert.ok(NAV_GROUPS.flatMap(g => g.items).length <= 10);
  assert.ok(NAV_ENTRIES.some(e => e.id === 'audit'));
});

test('workspaces are links, not admin routes', () => {
  assert.deepEqual(WORKSPACE_LINKS.map(w => w.path), ['/downloads', '/files']);
  assert.ok(!NAV_ENTRIES.some(e => e.path === '/files' || e.path === '/downloads'));
});

test('a non-admin sees only Files', () => {
  assert.deepEqual(visibleNavGroups({ isAdmin: false }).flatMap(g => g.items).map(i => i.id), ['files']);
  assert.equal(visibleNavGroups({ isAdmin: true }).flatMap(g => g.items).length, 10);
});

test('only administrators reach admin entries', () => {
  assert.equal(can({ isAdmin: true }, NAV_ENTRIES[0]), true);
  assert.equal(can({ isAdmin: false }, NAV_ENTRIES[0]), false);
  assert.equal(can(null, NAV_ENTRIES[0]), false);
});
