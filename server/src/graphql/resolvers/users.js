import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

import { User } from '../../models/User.js';
import { Follow } from '../../models/Follow.js';
import { requireUser, signToken } from '../../auth.js';
import { badInput, notFound } from '../../errors.js';
import { claimImage, deleteImage, imageUrl } from '../../images.js';
import { escapeRegex, toObjectId, validateLogin, validateProfile, validateRegister } from '../../validators.js';
import { canComment, isDuplicateKeyError, paginate, sameId, toIso } from '../helpers.js';
import { createLoaders } from '../loaders.js';

const BCRYPT_ROUNDS = 12;
// Compared against when the user does not exist, so login takes the same time
// whether or not the account exists (prevents username enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

/** After register/login, resolve the rest of the response as the new user. */
function authenticateContext(ctx, user) {
  ctx.userId = String(user._id);
  ctx.tokenInvalid = false;
  ctx.loaders = createLoaders(ctx.userId);
  return { token: signToken(user._id), user };
}

async function findUserByUsername(username) {
  const user = await User.findOne({ username: String(username).trim().toLowerCase() }).lean();
  if (!user) throw notFound('User');
  return user;
}

export const userResolvers = {
  User: {
    id: (u) => String(u._id),
    email: (u, _, ctx) => (sameId(u._id, ctx.userId) ? u.email : null),
    bio: (u) => u.bio ?? '',
    avatarUrl: (u) => imageUrl(u.avatar),
    coverUrl: (u) => imageUrl(u.cover),
    createdAt: (u) => toIso(u.createdAt),
    followerCount: (u, _, ctx) => ctx.loaders.followerCount.load(u._id),
    followingCount: (u, _, ctx) => ctx.loaders.followingCount.load(u._id),
    postCount: (u, _, ctx) => ctx.loaders.postCount.load(u._id),
    isMe: (u, _, ctx) => sameId(u._id, ctx.userId),
    isFollowedByMe: (u, _, ctx) => (sameId(u._id, ctx.userId) ? false : ctx.loaders.iFollow.load(u._id)),
    followsMe: (u, _, ctx) => (sameId(u._id, ctx.userId) ? false : ctx.loaders.followsMe.load(u._id)),
    canComment: (u, _, ctx) => canComment(ctx, u._id),
  },

  Query: {
    me: (_, __, ctx) => (ctx.userId ? ctx.loaders.user.load(ctx.userId) : null),

    user: async (_, { username }, ctx) => {
      requireUser(ctx);
      return User.findOne({ username: String(username).trim().toLowerCase() }).lean();
    },

    searchUsers: async (_, { query, limit }, ctx) => {
      requireUser(ctx);
      const q = String(query ?? '').trim().replace(/^@/, '');
      if (!q) return [];
      const n = Math.min(Math.max(Number(limit) || 8, 1), 20);
      const re = escapeRegex(q.slice(0, 60));
      return User.find({
        $or: [{ username: new RegExp(`^${re.toLowerCase()}`) }, { name: new RegExp(re, 'i') }],
      })
        .sort({ username: 1 })
        .limit(n)
        .lean();
    },

    /**
     * "People you may know": people followed by the people you follow, then
     * people who follow you that you don't follow back, then newest members.
     */
    suggestedUsers: async (_, { limit }, ctx) => {
      const me = new mongoose.Types.ObjectId(requireUser(ctx));
      const n = Math.min(Math.max(Number(limit) || 5, 1), 20);
      const followingIds = await Follow.find({ follower: me }).distinct('following');
      const exclude = [me, ...followingIds];
      const picked = [];
      const add = (ids) => {
        for (const id of ids) {
          if (picked.length >= n) break;
          if (!picked.some((p) => sameId(p, id))) picked.push(id);
        }
      };

      if (followingIds.length) {
        const fof = await Follow.aggregate([
          { $match: { follower: { $in: followingIds }, following: { $nin: exclude } } },
          { $group: { _id: '$following', mutual: { $sum: 1 } } },
          { $sort: { mutual: -1, _id: -1 } },
          { $limit: n },
        ]);
        add(fof.map((r) => r._id));
      }
      if (picked.length < n) {
        const fans = await Follow.find({ following: me, follower: { $nin: exclude } })
          .sort({ _id: -1 })
          .limit(n)
          .lean();
        add(fans.map((f) => f.follower));
      }
      if (picked.length < n) {
        const newest = await User.find({ _id: { $nin: [...exclude, ...picked] } }, { _id: 1 })
          .sort({ _id: -1 })
          .limit(n)
          .lean();
        add(newest.map((u) => u._id));
      }
      const users = await ctx.loaders.user.loadMany(picked);
      return users.filter((u) => u && !(u instanceof Error));
    },

    followers: async (_, { username, cursor, limit }, ctx) => {
      requireUser(ctx);
      const user = await findUserByUsername(username);
      const { items, nextCursor } = await paginate(Follow, { following: user._id }, { cursor, limit }, { defaultLimit: 20, maxLimit: 50 });
      const users = await ctx.loaders.user.loadMany(items.map((f) => f.follower));
      return { users: users.filter((u) => u && !(u instanceof Error)), nextCursor };
    },

    following: async (_, { username, cursor, limit }, ctx) => {
      requireUser(ctx);
      const user = await findUserByUsername(username);
      const { items, nextCursor } = await paginate(Follow, { follower: user._id }, { cursor, limit }, { defaultLimit: 20, maxLimit: 50 });
      const users = await ctx.loaders.user.loadMany(items.map((f) => f.following));
      return { users: users.filter((u) => u && !(u instanceof Error)), nextCursor };
    },
  },

  Mutation: {
    register: async (_, { input }, ctx) => {
      const { name, username, email, password } = validateRegister(input);

      const [usernameTaken, emailTaken] = await Promise.all([
        User.exists({ username }),
        User.exists({ email }),
      ]);
      const errors = {};
      if (usernameTaken) errors.username = 'That username is taken';
      if (emailTaken) errors.email = 'An account with that email already exists';
      if (Object.keys(errors).length) throw badInput(Object.values(errors)[0], errors);

      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      let user;
      try {
        user = await User.create({ name, username, email, passwordHash });
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          const field = Object.keys(err.keyPattern || {})[0] || 'username';
          throw badInput(`That ${field} is already in use`, { [field]: `That ${field} is already in use` });
        }
        throw err;
      }
      const lean = user.toObject();
      delete lean.passwordHash;
      return authenticateContext(ctx, lean);
    },

    login: async (_, { login, password }, ctx) => {
      const creds = validateLogin(login, password);
      const user = await User.findOne({ $or: [{ username: creds.login }, { email: creds.login }] })
        .select('+passwordHash')
        .lean();
      const ok = await bcrypt.compare(creds.password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok) throw badInput('Wrong username/email or password');
      delete user.passwordHash;
      return authenticateContext(ctx, user);
    },

    updateProfile: async (_, { input }, ctx) => {
      const me = requireUser(ctx);
      const current = await User.findById(me).lean();
      if (!current) throw notFound('User');

      const set = validateProfile(input);
      const toDelete = [];
      for (const [field, idKey, removeKey] of [
        ['avatar', 'avatarId', 'removeAvatar'],
        ['cover', 'coverId', 'removeCover'],
      ]) {
        if (input[idKey]) {
          set[field] = await claimImage(input[idKey], me);
          if (current[field]) toDelete.push(current[field]);
        } else if (input[removeKey]) {
          set[field] = null;
          if (current[field]) toDelete.push(current[field]);
        }
      }

      const updated = await User.findByIdAndUpdate(me, { $set: set }, { returnDocument: 'after' }).lean();
      await Promise.all(toDelete.map(deleteImage));
      ctx.loaders.user.clear(me);
      return updated;
    },

    follow: async (_, { userId }, ctx) => {
      const me = requireUser(ctx);
      const target = toObjectId(userId, 'User');
      if (sameId(target, me)) throw badInput("You can't follow yourself");
      const user = await User.findById(target).lean();
      if (!user) throw notFound('User');
      try {
        await Follow.updateOne(
          { follower: me, following: target },
          { $setOnInsert: { follower: me, following: target } },
          { upsert: true },
        );
      } catch (err) {
        if (!isDuplicateKeyError(err)) throw err; // concurrent follow: already following
      }
      ctx.loaders.iFollow.clear(target);
      ctx.loaders.followerCount.clear(target);
      return user;
    },

    unfollow: async (_, { userId }, ctx) => {
      const me = requireUser(ctx);
      const target = toObjectId(userId, 'User');
      const user = await User.findById(target).lean();
      if (!user) throw notFound('User');
      await Follow.deleteOne({ follower: me, following: target });
      ctx.loaders.iFollow.clear(target);
      ctx.loaders.followerCount.clear(target);
      return user;
    },
  },
};
