import React from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, ChevronRight, Clock3, Heart, ListVideo, Settings } from 'lucide-react';

// "My stuff": what you saved and watched, plus settings. Browsing lives under Browse.
export default function You() {
  const sections = [
    { title: 'Saved', links: [['Favorites', '/favorites', Heart], ['Watch later', '/watch-later', Bookmark], ['Playlists', '/playlists', ListVideo]] },
    { title: 'You', links: [['Activity', '/activity', Clock3], ['Settings', '/settings', Settings]] },
  ];
  return <div className="rs-page rs-you">
    <header className="rs-page-head"><div><p className="rs-eyebrow">Your library</p><h1 className="rs-page-title">My stuff</h1></div></header>
    {sections.map(section => <section key={section.title} className="rs-you-section" aria-labelledby={`you-${section.title}`}>
      <h2 id={`you-${section.title}`} className="rs-eyebrow">{section.title}</h2>
      <ul className="rs-you-list">
        {section.links.map(([label, path, Icon]) => <li key={path}><Link to={path} className="rs-you-link"><span className="rs-you-icon" aria-hidden="true"><Icon size={18} /></span><span>{label}</span><ChevronRight size={18} aria-hidden="true" /></Link></li>)}
      </ul>
    </section>)}
  </div>;
}
