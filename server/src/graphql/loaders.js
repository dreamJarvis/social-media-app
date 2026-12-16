import DataLoader from 'dataloader';
import mongoose from 'mongoose';

import { User } from '../models/User.js';
import { Post } from '../models/Post.js';
import { Like } from '../models/Like.js';
import { Follow } from '../models/Follow.js';

const oid = (id) => new mongoose.Types.ObjectId(String(id));
const opts = { cacheKeyFn: String };

function docsById(Model) {
  return new DataLoader(async (ids) => {
    const docs = await Model.find({ _id: { $in: ids.map(oid) } }).lean();
    const map = new Map(docs.map((d) => [String(d._id), d]));
    return ids.map((id) => map.get(String(id)) ?? null);
  }, opts);
}

function countBy(Model, field) {
  return new DataLoader(async (ids) => {
    const rows = await Model.aggregate([
      { $match: { [field]: { $in: ids.map(oid) } } },
      { $group: { _id: `$${field}`, n: { $sum: 1 } } },
    ]);
    const map = new Map(rows.map((r) => [String(r._id), r.n]));
    return ids.map((id) => map.get(String(id)) ?? 0);
  }, opts);
}

/** Batch "does a document exist with {fixedField: viewer, idField: id}" for many ids. */
function viewerEdge(viewerId, Model, fixedField, idField) {
  return new DataLoader(async (ids) => {
    if (!viewerId) return ids.map(() => false);
    const rows = await Model.find(
      { [fixedField]: oid(viewerId), [idField]: { $in: ids.map(oid) } },
      { [idField]: 1 },
    ).lean();
    const set = new Set(rows.map((r) => String(r[idField])));
    return ids.map((id) => set.has(String(id)));
  }, opts);
}

/** A fresh set of loaders is created for every request (per-request caching only). */
export function createLoaders(viewerId) {
  return {
    user: docsById(User),
    post: docsById(Post),
    followerCount: countBy(Follow, 'following'),
    followingCount: countBy(Follow, 'follower'),
    postCount: countBy(Post, 'author'),
    likedByMe: viewerEdge(viewerId, Like, 'user', 'post'),
    // viewer -> user
    iFollow: viewerEdge(viewerId, Follow, 'follower', 'following'),
    // user -> viewer
    followsMe: viewerEdge(viewerId, Follow, 'following', 'follower'),
  };
}
