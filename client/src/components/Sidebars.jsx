import { NavLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Compass, House, UserRound, Users } from 'lucide-react';

import { FOLLOWING, SUGGESTED_USERS } from '../graphql.js';
import { useAuth } from '../auth.jsx';
import { Avatar } from './ui.jsx';
import UserRow from './UserRow.jsx';

export function LeftSidebar() {
  const { me } = useAuth();
  const items = [
    { to: `/u/${me.username}`, label: me.name, icon: <Avatar user={me} size={36} link={false} />, end: true },
    { to: '/', label: 'Feed', icon: <span className="nav-icon c-blue"><House size={22} /></span>, end: true },
    { to: '/explore', label: 'Explore', icon: <span className="nav-icon c-violet"><Compass size={22} /></span> },
    { to: `/u/${me.username}/followers`, label: 'Followers', icon: <span className="nav-icon c-teal"><Users size={22} /></span> },
    { to: `/u/${me.username}/following`, label: 'Following', icon: <span className="nav-icon c-orange"><UserRound size={22} /></span> },
  ];
  return (
    <aside className="sidebar sidebar-left" aria-label="Shortcuts">
      <nav>
        {items.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className="side-link">
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <footer className="side-footer">Pingle © {new Date().getFullYear()}</footer>
    </aside>
  );
}

function Suggestions() {
  const { data } = useQuery(SUGGESTED_USERS, { fetchPolicy: 'cache-and-network' });
  const users = data?.suggestedUsers ?? [];
  if (!users.length) return null;
  return (
    <section className="side-section">
      <h3 className="side-title">People you may know</h3>
      {users.map((u) => (
        <UserRow key={u.id} user={u} size={36} compact />
      ))}
    </section>
  );
}

function FollowingList() {
  const { me } = useAuth();
  const { data } = useQuery(FOLLOWING, { variables: { username: me.username }, fetchPolicy: 'cache-and-network' });
  const users = data?.following.users ?? [];
  if (!users.length) return null;
  return (
    <section className="side-section">
      <h3 className="side-title">Following</h3>
      {users.slice(0, 12).map((u) => (
        <NavLink key={u.id} to={`/u/${u.username}`} className="side-link">
          <Avatar user={u} size={36} link={false} />
          <span>{u.name}</span>
        </NavLink>
      ))}
    </section>
  );
}

export function RightSidebar() {
  return (
    <aside className="sidebar sidebar-right" aria-label="People">
      <Suggestions />
      <FollowingList />
    </aside>
  );
}
