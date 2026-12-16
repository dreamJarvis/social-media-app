import mongoose from 'mongoose';

import { badInput } from '../errors.js';

export const toIso = (d) => (d ? new Date(d).toISOString() : null);
export const sameId = (a, b) => a != null && b != null && String(a) === String(b);

/**
 * Who may comment on a post by `authorId`?
 *
 *   "If user A follows user B, then A can comment under B's post, and vice-versa."
 *
 * A follow in either direction connects two people: if A follows B, then A can
 * comment on B's posts and B can comment on A's posts. Everyone can comment on
 * their own posts. This is the single place that rule lives; the UI reads it
 * through the `canComment` fields.
 */
export async function canComment(ctx, authorId) {
  if (!ctx.userId) return false;
  if (sameId(ctx.userId, authorId)) return true;
  const [iFollow, followsMe] = await Promise.all([
    ctx.loaders.iFollow.load(authorId),
    ctx.loaders.followsMe.load(authorId),
  ]);
  return iFollow || followsMe;
}

/**
 * Newest-first keyset pagination over _id.
 * Returns { items, nextCursor } where nextCursor is null on the last page.
 */
export async function paginate(Model, filter, { cursor, limit }, { defaultLimit = 10, maxLimit = 30 } = {}) {
  const n = Math.min(Math.max(Number(limit) || defaultLimit, 1), maxLimit);
  const query = { ...filter };
  if (cursor) {
    if (!mongoose.isObjectIdOrHexString(cursor)) throw badInput('Invalid cursor');
    query._id = { $lt: new mongoose.Types.ObjectId(String(cursor)) };
  }
  const docs = await Model.find(query).sort({ _id: -1 }).limit(n + 1).lean();
  const hasMore = docs.length > n;
  const items = hasMore ? docs.slice(0, n) : docs;
  return { items, nextCursor: hasMore ? String(items[items.length - 1]._id) : null };
}

export const isDuplicateKeyError = (err) => err?.code === 11000;
