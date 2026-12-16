import { userResolvers } from './users.js';
import { postResolvers } from './posts.js';
import { commentResolvers } from './comments.js';

const parts = [userResolvers, postResolvers, commentResolvers];

// Deep-merge one level: { Query: {...}, Mutation: {...}, User: {...}, ... }
export const resolvers = parts.reduce((acc, part) => {
  for (const [type, fields] of Object.entries(part)) acc[type] = { ...acc[type], ...fields };
  return acc;
}, {});
