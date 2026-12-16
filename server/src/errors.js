import { GraphQLError } from 'graphql';

/** Invalid input. `fields` maps input names to messages so forms can show them inline. */
export const badInput = (message, fields = undefined) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', ...(fields && { fields }) } });

export const unauthenticated = (message = 'You need to log in first') =>
  new GraphQLError(message, { extensions: { code: 'UNAUTHENTICATED' } });

export const forbidden = (message = 'You are not allowed to do that') =>
  new GraphQLError(message, { extensions: { code: 'FORBIDDEN' } });

export const notFound = (what = 'Item') =>
  new GraphQLError(`${what} not found`, { extensions: { code: 'NOT_FOUND' } });
