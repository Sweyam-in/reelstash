import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { NavItem, NavSection, Sidebar } from '@spatika/react';
import { ExternalLink } from 'lucide-react';
import { mediaHref } from '../../appLinks';
import { visibleNavGroups, navEntryFor } from '../lib/navigation';
import { formatCompact } from '../lib/format';
import { useSignals } from '../lib/signals';
import { useHealthLine } from './ConsoleTopBar';

// The board's mark: a projector lamp with the orange tick, on the brand green disc.
function BrandMark() {
  return <svg viewBox="0 0 48 48" width="32" height="32" aria-hidden="true"><defs><linearGradient id="rs-mark-g" gradientUnits="userSpaceOnUse" x1="20" y1="13" x2="29" y2="25"><stop offset="0" stopColor="#FF9A4D" /><stop offset="1" stopColor="#D9430F" /></linearGradient><linearGradient id="rs-mark-k" gradientUnits="userSpaceOnUse" x1="24" y1="9" x2="24" y2="39"><stop offset="0" stopColor="#8EE3CF" /><stop offset="1" stopColor="#2A917F" /></linearGradient></defs><circle cx="24" cy="24" r="22" fill="#123C36" stroke="#2A5A52" /><path d="M24 9.5A9.6 9.6 0 0 1 28.6 27.6L32.6 36.4Q33.2 38.5 31 38.5H17Q14.8 38.5 15.4 36.4L19.4 27.6A9.6 9.6 0 0 1 24 9.5Z" fill="url(#rs-mark-k)" /><g transform="translate(0 -4.9)"><path d="M19.8 24.4L22.9 27.5L28.4 20.6" fill="none" stroke="url(#rs-mark-g)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></g></svg>;
}

function HealthLine() {
  const { label, tone } = useHealthLine();
  return <a href="/admin/system" className="console-side-health" aria-label={`System status: ${label}`}><i data-tone={tone} aria-hidden="true" /><span>{label}</span></a>;
}

// The one sidebar of ReelStash. Admin, Files and Downloads are separate bundles on the same
// origin, and each renders this sidebar: a place in the bundle you are in is a router link, a place
// in another bundle is a plain link (a page load). `current` names the bundle: admin | files | downloads.
export function ConsoleSidebar({ session, current = 'admin', meta: extraMeta = {} }) {
  const { pathname } = useLocation();
  const { reviewCount, summary } = useSignals();
  const active = current === 'admin' ? navEntryFor(pathname)?.parent?.id : (current === 'downloads' ? 'arrivals' : current);

  function meta(item) {
    if (extraMeta[item.id] != null) return extraMeta[item.id];
    if (item.id === 'review' && reviewCount > 0) return <span className="console-nav-count" data-tone="warn" aria-label={`${reviewCount} items waiting`}>{formatCompact(reviewCount)}</span>;
    if (item.id === 'settings' && summary.issues > 0) return <span className="console-nav-count" data-tone={summary.tone} aria-label={`${summary.issues} system issues`}>{summary.issues}</span>;
    return undefined;
  }

  const homeHref = session?.isAdmin ? '/admin' : '/files';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const brandBody = <><BrandMark /><span><b>ReelStash</b><small>{host || 'Admin, Files & Downloads'}</small></span></>;
  const brand = (homeHref === '/admin' && current === 'admin') || (homeHref === '/files' && current === 'files')
    ? <Link to={homeHref} className="console-brand">{brandBody}</Link>
    : <a href={homeHref} className="console-brand">{brandBody}</a>;

  return <Sidebar className="console-sidebar" aria-label="Console navigation"
    header={brand}
    footer={<div className="console-sidebar__foot">
      {extraMeta.speeds}
      {session?.isAdmin && <HealthLine />}
      <span className="console-side-health" data-quiet><span className="console-side-kbd">⌘K</span> search anything</span>
      <a href={mediaHref('/')}><ExternalLink size={12} aria-hidden="true" />Open the ReelStash library</a>
    </div>}>
    {visibleNavGroups(session).map(group => <NavSection key={group.id} title={group.title || undefined}>
      {group.items.map(item => {
        const isActive = item.id === active;
        const sameApp = (item.app || 'admin') === current;
        return <NavItem key={item.id} asChild label={item.label} icon={<item.icon size={16} aria-hidden="true" />} active={isActive} meta={meta(item)}>
          {sameApp ? <Link to={item.path} aria-current={isActive ? 'page' : undefined} /> : <a href={item.path} aria-current={isActive ? 'page' : undefined} />}
        </NavItem>;
      })}
    </NavSection>)}
  </Sidebar>;
}
