import { useCallback, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { ArrowLeft, Compass, House, LogOut, Moon, Search, Sun, UserRound } from 'lucide-react';

import { SEARCH_USERS } from '../graphql.js';
import { useAuth } from '../auth.jsx';
import { useTheme } from '../theme.js';
import { useDebounced, useDismiss } from '../hooks.js';
import { Avatar, Spinner } from './ui.jsx';

export function Logo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo-mark">
      <defs>
        <linearGradient id="pingle-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#pingle-g)" />
      <path
        d="M22 50V20.5c0-1.4 1.1-2.5 2.5-2.5H34c7.7 0 13 4.9 13 11.8S41.7 41.6 34 41.6h-5V50c0 1.1-.9 2-2 2h-3c-1.1 0-2-.9-2-2Zm7-15h4.6c3.6 0 6.1-2.1 6.1-5.2s-2.5-5.2-6.1-5.2H29V35Z"
        fill="#fff"
      />
    </svg>
  );
}

function SearchBox() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false); // small screens
  const close = useCallback(() => {
    setOpen(false);
    setExpanded(false);
  }, []);
  const ref = useDismiss(open || expanded, close);
  const term = useDebounced(q.trim(), 200);
  const { data, loading } = useQuery(SEARCH_USERS, { variables: { query: term, limit: 6 }, skip: !term });
  const results = term ? (data?.searchUsers ?? []) : [];

  const go = (path) => {
    close();
    setQ('');
    navigate(path);
  };

  return (
    <div className={`search${expanded ? ' expanded' : ''}`} ref={ref}>
      <button type="button" className="icon-btn filled search-toggle" onClick={() => setExpanded(true)} aria-label="Search">
        <Search size={20} />
      </button>
      <form
        className="search-form"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        {expanded && (
          <button type="button" className="icon-btn" onClick={close} aria-label="Close search">
            <ArrowLeft size={20} />
          </button>
        )}
        <label className="search-field">
          <Search size={16} />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder="Search Pingle"
            aria-label="Search people"
            autoFocus={expanded}
          />
        </label>
      </form>
      {open && q.trim() && (
        <div className="search-results card">
          {loading && !results.length && (
            <div className="center pad">
              <Spinner size={20} />
            </div>
          )}
          {results.map((u) => (
            <button key={u.id} type="button" className="search-item" onClick={() => go(`/u/${u.username}`)}>
              <Avatar user={u} size={36} link={false} />
              <span>
                <span className="strong">{u.name}</span>
                <span className="muted small"> @{u.username}</span>
              </span>
            </button>
          ))}
          {!loading && term && !results.length && <div className="pad muted small">No people found for “{term}”</div>}
          <button type="button" className="search-item search-all" onClick={() => go(`/search?q=${encodeURIComponent(q.trim())}`)}>
            <span className="search-all-icon">
              <Search size={16} />
            </span>
            <span>
              Search for <strong>{q.trim()}</strong>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const { me, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);

  return (
    <div className="menu-wrap" ref={ref}>
      <button type="button" className="account-btn" onClick={() => setOpen((o) => !o)} aria-label="Account" aria-expanded={open}>
        <Avatar user={me} size={40} link={false} />
      </button>
      {open && (
        <div className="menu menu-right account-menu" role="menu">
          <Link to={`/u/${me.username}`} className="account-card" onClick={close}>
            <Avatar user={me} size={40} link={false} />
            <div>
              <div className="strong">{me.name}</div>
              <div className="muted small">See your profile</div>
            </div>
          </Link>
          <div className="menu-sep" />
          <button type="button" role="menuitem" className="menu-item" onClick={() => (close(), navigate(`/u/${me.username}`))}>
            <span className="menu-icon round">
              <UserRound size={18} />
            </span>
            Profile
          </button>
          <button type="button" role="menuitem" className="menu-item" onClick={toggle}>
            <span className="menu-icon round">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</span>
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              close();
              logout();
              navigate('/login');
            }}
          >
            <span className="menu-icon round">
              <LogOut size={18} />
            </span>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

export default function Header() {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <Link to="/" className="brand" aria-label="Pingle home">
          <Logo size={40} />
        </Link>
        <SearchBox />
      </div>
      <nav className="topbar-center" aria-label="Main">
        <NavLink to="/" end className="tab" title="Feed">
          <House size={26} />
        </NavLink>
        <NavLink to="/explore" className="tab" title="Explore">
          <Compass size={26} />
        </NavLink>
      </nav>
      <div className="topbar-right">
        <AccountMenu />
      </div>
    </header>
  );
}
