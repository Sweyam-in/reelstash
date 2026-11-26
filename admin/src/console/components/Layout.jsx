import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { navEntryFor, tabsOf } from '../lib/navigation';
import { usePlaceCounts } from '../lib/placeCounts';
import { formatNumber } from '../lib/format';
import { Skeleton } from '@spatika/react';
import { ArrowLeft, ChevronRight } from 'lucide-react';

/** Page title block: what this page is for, plus its actions. One primary action at most.
 *  On a top-level page of a place with several views (Library, Storage, Activity, Settings…) the
 *  place's section tabs follow the header, so every page gets them in the same spot. */
export function PageHeader({ title, subtitle, actions, back }) {
  const { pathname } = useLocation();
  const entry = navEntryFor(pathname);
  // Bare places (Library) lead with their tab row; actions sit at its right end.
  if (!back && entry?.path === pathname && entry.parent?.bareHeader) {
    return <header className="console-page-header console-page-header--bare">
      <h1 className="console-sr-only">{title}</h1>
      {subtitle && <p className="console-sr-only">{subtitle}</p>}
      <PlaceTabs end={actions} />
    </header>;
  }
  return <>
  <header className="console-page-header">
    <div className="console-page-header__copy">
      {back && <Link to={back.to} className="console-page-header__back"><ArrowLeft size={14} aria-hidden="true" />{back.label}</Link>}
      <h1 className="console-page-header__title">{title}</h1>
      {subtitle && <p className="console-page-header__subtitle">{subtitle}</p>}
    </div>
    {actions && <div className="console-page-header__actions">{actions}</div>}
  </header>
  {!back && <PlaceTabs />}
  </>;
}

/** The section tabs of the place the current page belongs to; nothing on a detail page or a single-view place. */
export function PlaceTabs({ end }) {
  const { pathname } = useLocation();
  const entry = navEntryFor(pathname);
  const counts = usePlaceCounts(entry?.parent?.id);
  if (!entry || entry.path !== pathname || !entry.parent?.tabs || entry.parent.hideTabs || entry.parent.sideTabs) return null;
  const tabs = tabsOf(entry.parent.id);
  return <div className="console-place-tabs">
    <nav className="console-segmented-tabs console-segmented-tabs--page" aria-label={`${entry.parent.label} sections`}>
      {tabs.map(tab => <Link key={tab.path} to={tab.path} aria-current={tab.path === entry.path ? 'page' : undefined}>{tab.label}{counts[tab.id] != null && <span className="console-segmented-tabs__count">{formatNumber(counts[tab.id])}</span>}</Link>)}
    </nav>
    {end && <div className="console-place-tabs__end">{end}</div>}
  </div>;
}

/** Vertical rhythm and max width for a page body. */
export function PageStack({ children, className = '' }) {
  return <div className={`console-stack ${className}`.trim()}>{children}</div>;
}

/** A framed object: table, chart, feed. `bodyless` lets children run edge to edge (tables, lists). */
export function Panel({ title, subtitle, actions, footer, children, className = '', id, bodyless = false, ...rest }) {
  return <section className={`console-panel ${className}`.trim()} id={id} aria-label={typeof title === 'string' ? title : undefined} {...rest}>
    {(title || actions) && <div className="console-panel__head">
      <div>{title && <h2>{title}</h2>}{subtitle && <p className="console-panel__sub">{subtitle}</p>}</div>
      {actions && <div className="console-panel__actions">{actions}</div>}
    </div>}
    {bodyless ? children : <div className="console-panel__body">{children}</div>}
    {footer && <div className="console-panel__foot">{footer}</div>}
  </section>;
}

export function PanelLink({ to, children }) {
  return <Link to={to} className="console-section__link">{children}<ChevronRight size={14} aria-hidden="true" /></Link>;
}

/**
 * One ruled row of figures, used where a card grid would compete with the working table.
 * items: [{ label, value, detail, tone: 'ok'|'warning'|'danger', to }]
 */
export function MetricStrip({ items, label, loading = false }) {
  return <dl className="console-metrics" aria-label={label} aria-busy={loading || undefined}>
    {items.map(item => {
      const body = <>
        <dt>{item.label}</dt>
        <dd>
          {loading ? <>
            <Skeleton className="console-metrics__skeleton-value" />
            <Skeleton className="console-metrics__skeleton-detail" />
          </> : <>
            <span className="console-metrics__value">{item.value}</span>
            {item.detail && <span className="console-metrics__detail">{item.detail}</span>}
          </>}
        </dd>
      </>;
      return <div key={item.label} className="console-metrics__item" data-tone={item.tone ?? 'default'}>
        {item.to && !loading ? <Link to={item.to} className="console-metrics__link">{body}</Link> : item.href && !loading ? <a href={item.href} className="console-metrics__link">{body}</a> : body}
      </div>;
    })}
  </dl>;
}

/** Kept for older call sites: section tabs now come with PageHeader (PlaceTabs). */
export function SectionTabs() {
  return null;
}

/** Places whose sections sit in a side column (Settings): the column, then the page beside it. */
export function SideSections({ children }) {
  const { pathname } = useLocation();
  const entry = navEntryFor(pathname);
  if (!entry?.parent?.sideTabs) return children;
  const tabs = tabsOf(entry.parent.id);
  return <div className="booth-side-sections">
    <nav className="booth-side-sections__nav" aria-label={`${entry.parent.label} sections`}>
      <p className="booth-side-sections__title">{entry.parent.label}</p>
      {tabs.map(tab => <Link key={tab.path} to={tab.path} className="booth-ri" aria-current={pathname === tab.path || pathname.startsWith(`${tab.path}/`) ? 'page' : undefined}>{tab.label}</Link>)}
    </nav>
    <div className="booth-side-sections__main">{children}</div>
  </div>;
}
