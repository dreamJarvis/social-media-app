import mongoose from 'mongoose';

import { Post } from '../../models/Post.js';
import { Comment } from '../../models/Comment.js';
import { Like } from '../../models/Like.js';
import { Follow } from '../../models/Follow.js';
import { User } from '../../models/User.js';
import { requireUser } from '../../auth.js';
import { badInput, forbidden, notFound } from '../../errors.js';
import { claimImage, deleteImage, imageUrl } from '../../images.js';
import { cleanBody, LIMITS, toObjectId } from '../../validators.js';
import { canComment, isDuplicateKeyError, paginate, sameId, toIso } from '../helpers.js';

const page = ({ items, nextCursor }) => ({ posts: items, nextCursor });

async function loadOwnPost(id, me) {
  const post = await Post.findById(toObjectId(id, 'Post')).lean();
  if (!post) throw notFound('Post');
  if (!sameId(post.author, me)) throw forbidden('You can only change your own posts');
  return post;
}

export const postResolvers = {
  Post: {
    id: (p) => String(p._id),
    author: (p, _, ctx) => ctx.loaders.user.load(p.author),
    body: (p) => p.body ?? '',
    imageUrl: (p) => imageUrl(p.image),
    isShare: (p) => Boolean(p.sharedPost),
    sharedPost: (p, _, ctx) => (p.sharedPost ? ctx.loaders.post.load(p.sharedPost) : null),
    likeCount: (p) => p.likeCount ?? 0,
    commentCount: (p) => p.commentCount ?? 0,
    shareCount: (p) => p.shareCount ?? 0,
    likedByMe: (p, _, ctx) => ctx.loaders.likedByMe.load(p._id),
    isMine: (p, _, ctx) => sameId(p.author, ctx.userId),
    canComment: (p, _, ctx) => canComment(ctx, p.author),
    createdAt: (p) => toIso(p.createdAt),
    editedAt: (p) => toIso(p.editedAt),
  },

  Query: {
    feed: async (_, args, ctx) => {
      const me = new mongoose.Types.ObjectId(requireUser(ctx));
      const following = await Follow.find({ follower: me }).distinct('following');
      return page(await paginate(Post, { author: { $in: [me, ...following] } }, args));
    },

    explore: async (_, args, ctx) => {
      requireUser(ctx);
      return page(await paginate(Post, {}, args));
    },

    userPosts: async (_, { username, ...args }, ctx) => {
      requireUser(ctx);
      const user = await User.findOne({ username: String(username).trim().toLowerCase() }, { _id: 1 }).lean();
      if (!user) throw notFound('User');
      return page(await paginate(Post, { author: user._id }, args));
    },

    post: async (_, { id }, ctx) => {
      requireUser(ctx);
      if (!mongoose.isObjectIdOrHexString(id)) return null;
      return ctx.loaders.post.load(id);
    },
  },

  Mutation: {
    createPost: async (_, { input }, ctx) => {
      const me = requireUser(ctx);
      const body = cleanBody(input.body, LIMITS.postBody, 'Post');
      if (!body && !input.imageId) throw badInput('Write something or add a photo', { body: 'Write something or add a photo' });
      const image = input.imageId ? await claimImage(input.imageId, me) : null;
      const post = await Post.create({ author: me, body, image });
      return post.toObject();
    },

    updatePost: async (_, { id, input }, ctx) => {
      const me = requireUser(ctx);
      const post = await loadOwnPost(id, me);
      const set = {};
      let oldImage = null;

      if (input.body !== undefined && input.body !== null) set.body = cleanBody(input.body, LIMITS.postBody, 'Post');
      if ((input.imageId || input.removeImage) && post.sharedPost) throw badInput('A shared post cannot have its own photo');
      if (input.imageId) {
        set.image = await claimImage(input.imageId, me);
        oldImage = post.image;
      } else if (input.removeImage) {
        set.image = null;
        oldImage = post.image;
      }

      const finalBody = set.body ?? post.body;
      const finalImage = 'image' in set ? set.image : post.image;
      if (!post.sharedPost && !finalBody && !finalImage) {
        throw badInput('A post needs some text or a photo', { body: 'Write something or add a photo' });
      }
      if (Object.keys(set).length === 0) return post;

      set.editedAt = new Date();
      const updated = await Post.findOneAndUpdate({ _id: post._id, author: me }, { $set: set }, { returnDocument: 'after' }).lean();
      if (oldImage) await deleteImage(oldImage);
      ctx.loaders.post.clear(post._id);
      return updated;
    },

    deletePost: async (_, { id }, ctx) => {
      const me = requireUser(ctx);
      const post = await loadOwnPost(id, me);
      await Post.deleteOne({ _id: post._id, author: me });
      await Promise.all([
        Comment.deleteMany({ post: post._id }),
        Like.deleteMany({ post: post._id }),
        deleteImage(post.image),
        // Shares of this post stay on their sharers' timelines as
        // "content unavailable"; un-count this share on the original.
        post.sharedPost &&
          Post.updateOne({ _id: post.sharedPost, shareCount: { $gt: 0 } }, { $inc: { shareCount: -1 } }),
      ]);
      return String(post._id);
    },

    sharePost: async (_, { id, body }, ctx) => {
      const me = requireUser(ctx);
      let original = await Post.findById(toObjectId(id, 'Post')).lean();
      if (!original) throw notFound('Post');
      if (original.sharedPost) {
        // Sharing a share shares the original post.
        original = await Post.findById(original.sharedPost).lean();
        if (!original) throw badInput('The original post is no longer available');
      }
      const text = cleanBody(body, LIMITS.postBody, 'Post');
      const share = await Post.create({ author: me, body: text, sharedPost: original._id });
      await Post.updateOne({ _id: original._id }, { $inc: { shareCount: 1 } });
      ctx.loaders.post.clear(original._id);
      return share.toObject();
    },

    toggleLike: async (_, { postId }, ctx) => {
      const me = requireUser(ctx);
      const _id = toObjectId(postId, 'Post');
      if (!(await Post.exists({ _id }))) throw notFound('Post');

      const removed = await Like.findOneAndDelete({ post: _id, user: me });
      if (removed) {
        await Post.updateOne({ _id, likeCount: { $gt: 0 } }, { $inc: { likeCount: -1 } });
      } else {
        try {
          await Like.create({ post: _id, user: me });
          await Post.updateOne({ _id }, { $inc: { likeCount: 1 } });
        } catch (err) {
          if (!isDuplicateKeyError(err)) throw err; // a concurrent request already liked it
        }
      }
      ctx.loaders.likedByMe.clear(_id);
      ctx.loaders.post.clear(_id);
      return Post.findById(_id).lean();
    },
  },
};
