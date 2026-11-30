import React from 'react';
import { Link } from 'react-router-dom';

// The second column of the Files and Downloads places: their own folders, locations, filters,
// categories and tags. The first column is the shared ReelStash sidebar (ConsoleSidebar).
// sections: [{ title, action, items: [{ key, label, icon, to, active, meta, disabled, title }] }]
export function WorkspaceRail({ label, sections, footer }) {
  return <nav className="ws-rail" aria-label={label}>
    {sections.filter(section => section.items.length || section.action).map(section => <div key={section.title || 'main'} className="ws-rail__section">
      {section.title && <div className="ws-rail__title"><span>{section.title}</span>{section.action}</div>}
      {section.items.map(item => {
        const body = <>{item.icon}<span className="ws-rail__label">{item.label}</span>{item.meta != null && <span className="ws-rail__meta">{item.meta}</span>}</>;
        if (item.disabled) return <span key={item.key || item.label} className="ws-rail__item" aria-disabled="true" title={item.title}>{body}</span>;
        if (item.href) return <a key={item.key || item.label} href={item.href} className="ws-rail__item" title={item.title}>{body}</a>;
        return <Link key={item.key || item.label} to={item.to} className="ws-rail__item" aria-current={item.active ? 'page' : undefined} title={item.title}>{body}</Link>;
      })}
    </div>)}
    {footer && <div className="ws-rail__section ws-rail__foot">{footer}</div>}
  </nav>;
}
