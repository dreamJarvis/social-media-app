import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Lock, Search } from 'lucide-react';

import { POST, SEARCH_USERS } from '../graphql.js';
import { errorMessage } from '../lib/errors.js';
import PostCard from '../components/PostCard.jsx';
import UserRow from '../components/UserRow.jsx';
import { EmptyState, ErrorCard, PageSpinner } from '../components/ui.jsx';

export function PostPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useQuery(POST, { variables: { id }, fetchPolicy: 'cache-and-network' });

  let content;
  if (!data?.post && loading) content = <PageSpinner />;
  else if (!data && error) content = <ErrorCard message={errorMessage(error)} onRetry={refetch} />;
  else if (!data?.post) {
    content = (
      <EmptyState icon={<Lock size={32} />} title="This content isn't available right now">
        It may have been deleted by its owner.{' '}
        <Link to="/" className="link">
          Go to your feed
        </Link>
      </EmptyState>
    );
  } else {
    content = <PostCard key={data.post.id} post={data.post} expanded onDeleted={() => navigate('/', { replace: true })} />;
  }
  return <div className="narrow">{content}</div>;
}

export function SearchPage() {
  const [params] = useSearchParams();
  const q = (params.get('q') || '').trim();
  const { data, loading, error } = useQuery(SEARCH_USERS, { variables: { query: q, limit: 20 }, skip: !q });
  const users = data?.searchUsers ?? [];

  return (
    <div className="narrow">
      <div className="card people-card">
        <h2>
          <Search size={20} /> {q ? <>People matching “{q}”</> : 'Search people'}
        </h2>
        {!q && <p className="muted">Type a name or username in the search box at the top.</p>}
        {q && loading && !data && <PageSpinner />}
        {q && error && <p className="form-error">{errorMessage(error)}</p>}
        {q && data && users.length === 0 && <p className="muted">No one found. Try a different name.</p>}
        <div className="people-list">
          {users.map((u) => (
            <UserRow key={u.id} user={u} size={56} showBio />
          ))}
        </div>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="narrow">
      <EmptyState icon={<Lock size={32} />} title="This page isn't available">
        The link may be broken, or the page may have been removed.{' '}
        <Link to="/" className="link">
          Go to your feed
        </Link>
      </EmptyState>
    </div>
  );
}
