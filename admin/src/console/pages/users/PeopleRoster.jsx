import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { getUsers } from '../../../api';
import { SkeletonRows, Status, UserAvatar } from '../../components';
import { timeAgo, userLabel } from '../../lib/format';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { useResource } from '../../lib/useResource';
import { userStatus } from '../../lib/users';

// Everyone, beside the person you have open: move between people without going back to the list.
// Shown on wide screens only; the full list with filters and sorting stays on People & access.
export function PeopleRoster({ currentId }) {
  const [q, setQ] = useState('');
  const [who, setWho] = useState('');
  const query = useDebouncedValue(q.trim(), 250);
  const users = useResource(() => getUsers({ limit: 200, offset: 0, q: query, sort: 'name', dir: 'asc', ...(who === 'admins' ? { role: 'ADMIN' } : who === 'disabled' ? { status: 'disabled' } : {}) }), [query, who]);
  const items = users.data?.items || [];
  return <nav className="console-panel console-roster" aria-label="People">
    <div className="console-table-toolbar console-roster__search">
      <label className="booth-search"><Search size={14} aria-hidden="true" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search people" aria-label="Search people" /></label>
      <select className="console-select" aria-label="Filter people" value={who} onChange={e => setWho(e.target.value)}><option value="">Everyone</option><option value="admins">Admins</option><option value="disabled">Disabled</option></select>
    </div>
    {users.loading && !users.data ? <SkeletonRows rows={6} /> : <ul>
      {items.map(u => {
        const st = userStatus(u);
        return <li key={u.id}><Link to={`/admin/users/${u.id}`} className="console-row" aria-current={String(u.id) === String(currentId) ? 'page' : undefined}>
          <UserAvatar name={userLabel(u)} email={u.email} size={30} />
          <span className="console-roster__name"><b>{userLabel(u)}</b><small>{[u.role === 'ADMIN' ? 'Administrator' : 'User', u.lastLoginAt ? `signed in ${timeAgo(u.lastLoginAt)}` : 'never signed in'].join(' · ')}</small></span>
          <Status tone={st.tone}>{st.label}</Status>
        </Link></li>;
      })}
      {!items.length && <li className="console-muted console-small console-roster__empty">No one matches.</li>}
    </ul>}
    <div className="console-roster__foot">
      <Link to="/admin/users?view=table" className="console-link console-small">Table with sorting</Link>
      <Link to="/admin/users?new=1" className="console-link console-small"><Plus size={12} aria-hidden="true" /> Add</Link>
    </div>
  </nav>;
}
