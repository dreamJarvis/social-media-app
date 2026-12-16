import { ApolloClient, ApolloLink, CombinedGraphQLErrors, HttpLink, InMemoryCache } from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import { ErrorLink } from '@apollo/client/link/error';

import { API_URL, tokenStore } from './api.js';

export const UNAUTHENTICATED_EVENT = 'pingle:unauthenticated';

/**
 * Cursor pagination: a request without a cursor (first page / refresh)
 * replaces the list, a request with a cursor appends to it.
 */
function cursorPage(listField, keyArgs = false) {
  return {
    keyArgs,
    merge(existing, incoming, { args }) {
      if (!existing || !args?.cursor) return incoming;
      const seen = new Set(existing[listField].map((ref) => ref.__ref));
      return {
        ...incoming,
        [listField]: [...existing[listField], ...incoming[listField].filter((ref) => !seen.has(ref.__ref))],
      };
    },
  };
}

const cache = new InMemoryCache({
  typePolicies: {
    Query: {
      fields: {
        feed: cursorPage('posts'),
        explore: cursorPage('posts'),
        userPosts: cursorPage('posts', ['username']),
        comments: cursorPage('comments', ['postId']),
        followers: cursorPage('users', ['username']),
        following: cursorPage('users', ['username']),
        post: {
          // Serve /posts/:id instantly from posts already loaded in a feed.
          // (null = the server said it doesn't exist; keep that, don't redirect.)
          read(existing, { args, toReference }) {
            return existing !== undefined ? existing : toReference({ __typename: 'Post', id: args?.id });
          },
        },
      },
    },
    Post: {
      fields: {
        // When an original post is deleted (evicted), shares show it as unavailable.
        sharedPost: {
          read(existing, { canRead }) {
            return existing && canRead(existing) ? existing : null;
          },
        },
      },
    },
  },
});

const httpLink = new HttpLink({ uri: `${API_URL}/graphql` });

const authLink = new SetContextLink(({ headers }) => {
  const token = tokenStore.get();
  return { headers: { ...headers, ...(token && { authorization: `Bearer ${token}` }) } };
});

// An expired / invalid session anywhere logs the user out.
const errorLink = new ErrorLink(({ error }) => {
  if (CombinedGraphQLErrors.is(error) && error.errors.some((e) => e.extensions?.code === 'UNAUTHENTICATED')) {
    window.dispatchEvent(new Event(UNAUTHENTICATED_EVENT));
  }
});

export const client = new ApolloClient({
  link: ApolloLink.from([errorLink, authLink, httpLink]),
  cache,
});
