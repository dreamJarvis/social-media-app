import { useCallback, useState } from 'react';
import { useQuery } from '@apollo/client/react';

import { useInfiniteScroll } from '../hooks.js';
import { errorMessage } from '../lib/errors.js';
import { ErrorCard, PostSkeleton, Spinner } from './ui.jsx';
import PostCard from './PostCard.jsx';

/** Infinite, cursor-paginated list of posts for any query returning { posts, nextCursor }. */
export default function PostList({ query, field, variables, empty }) {
  const { data, loading, error, fetchMore, refetch } = useQuery(query, {
    variables,
    fetchPolicy: 'cache-and-network',
    nextFetchPolicy: 'cache-first',
  });
  const page = data?.[field];
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(null);

  const loadMore = useCallback(async () => {
    if (!page?.nextCursor || loadingMore || moreError) return;
    setLoadingMore(true);
    try {
      await fetchMore({ variables: { cursor: page.nextCursor } });
    } catch (err) {
      setMoreError(err);
    } finally {
      setLoadingMore(false);
    }
  }, [page?.nextCursor, loadingMore, moreError, fetchMore]);

  const sentinel = useInfiniteScroll(loadMore, {
    enabled: Boolean(page?.nextCursor) && !moreError,
    version: page?.posts.length,
  });

  if (!page && loading) {
    return (
      <>
        <PostSkeleton />
        <PostSkeleton />
      </>
    );
  }
  if (!page) return <ErrorCard message={errorMessage(error)} onRetry={refetch} />;
  if (page.posts.length === 0) return empty;

  return (
    <div className="post-list">
      {page.posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
      <div ref={sentinel} />
      {loadingMore && (
        <div className="center pad">
          <Spinner />
        </div>
      )}
      {moreError && (
        <div className="center pad muted">
          Couldn&apos;t load more posts.{' '}
          <button type="button" className="link-btn" onClick={() => setMoreError(null)}>
            Try again
          </button>
        </div>
      )}
      {!page.nextCursor && page.posts.length > 3 && <div className="end-of-feed">You&apos;re all caught up</div>}
    </div>
  );
}
