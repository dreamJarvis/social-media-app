// Small helpers that keep the Apollo cache in sync after mutations, so the UI
// updates instantly without refetching whole feeds.

const userKey = (cache, id) => cache.identify({ __typename: 'User', id });
const postKey = (cache, id) => cache.identify({ __typename: 'Post', id });

export function bumpUserCount(cache, userId, field, delta) {
  cache.modify({
    id: userKey(cache, userId),
    fields: { [field]: (n) => (typeof n === 'number' ? Math.max(0, n + delta) : n) },
  });
}

export function bumpPostCount(cache, postId, field, delta) {
  cache.modify({
    id: postKey(cache, postId),
    fields: { [field]: (n) => (typeof n === 'number' ? Math.max(0, n + delta) : n) },
  });
}

/** Puts a newly created post (or share) at the top of every feed it belongs in. */
export function addPostToFeeds(cache, post, me) {
  const prepend = (existing, { toReference }) =>
    existing ? { ...existing, posts: [toReference(post), ...existing.posts] } : existing;
  cache.modify({
    fields: {
      feed: prepend,
      explore: prepend,
      userPosts: (existing, details) =>
        details.storeFieldName.includes(`"username":"${me.username}"`) ? prepend(existing, details) : existing,
    },
  });
  bumpUserCount(cache, me.id, 'postCount', 1);
}

export function removePostFromCache(cache, post, me) {
  if (post.isShare && post.sharedPost) bumpPostCount(cache, post.sharedPost.id, 'shareCount', -1);
  bumpUserCount(cache, me.id, 'postCount', -1);
  cache.evict({ id: postKey(cache, post.id) });
  cache.gc();
}

/** After (un)following someone the feed and follower lists are stale; drop them so they refetch. */
export function invalidateAfterFollowChange(cache, meId, delta) {
  bumpUserCount(cache, meId, 'followingCount', delta);
  cache.evict({ id: 'ROOT_QUERY', fieldName: 'feed' });
  cache.evict({ id: 'ROOT_QUERY', fieldName: 'followers' });
  cache.evict({ id: 'ROOT_QUERY', fieldName: 'following' });
  cache.gc();
}
