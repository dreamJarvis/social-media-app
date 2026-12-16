import { Navigate, Outlet, useLocation } from 'react-router';

import { useAuth } from '../auth.jsx';
import Header from './Header.jsx';
import { PageSpinner } from './ui.jsx';

function SessionError() {
  const { retry, logout } = useAuth();
  return (
    <div className="auth-page">
      <div className="card auth-card center-text">
        <h2>Can&apos;t reach Pingle</h2>
        <p className="muted">The server isn&apos;t responding. Check your connection and try again.</p>
        <div className="row-center">
          <button type="button" className="btn btn-primary" onClick={retry}>
            Try again
          </button>
          <button type="button" className="btn btn-ghost" onClick={logout}>
            Log out
          </button>
        </div>
      </div>
    </div>
  );
}

/** Signed-in shell: top bar + page. Redirects to /login when signed out. */
export function AppLayout() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <PageSpinner />;
  if (status === 'error') return <SessionError />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return (
    <>
      <Header />
      <main className="app-main">
        <Outlet />
      </main>
    </>
  );
}

/** Login / sign-up pages: bounce signed-in users to the app. */
export function GuestLayout() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <PageSpinner />;
  if (status === 'authenticated') return <Navigate to={location.state?.from || '/'} replace />;
  return <Outlet />;
}
