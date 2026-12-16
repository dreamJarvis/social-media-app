import { Comment } from '../../models/Comment.js';
import { Post } from '../../models/Post.js';
import { requireUser } from '../../auth.js';
import { badInput, forbidden, notFound } from '../../errors.js';
import { cleanBody, LIMITS, toObjectId } from '../../validators.js';
import { canComment, paginate, sameId, toIso } from '../helpers.js';

function commentBody(body) {
  const text = cleanBody(body, LIMITS.commentBody, 'Comment');
  if (!text) throw badInput('Comment cannot be empty', { body: 'Comment cannot be empty' });
  return text;
}

export const commentResolvers = {
  Comment: {
    id: (c) => String(c._id),
    postId: (c) => String(c.post),
    author: (c, _, ctx) => ctx.loaders.user.load(c.author),
    body: (c) => c.body,
    createdAt: (c) => toIso(c.createdAt),
    editedAt: (c) => toIso(c.editedAt),
    isMine: (c, _, ctx) => sameId(c.author, ctx.userId),
    // Comment authors can delete their comments; post owners can remove any
    // comment on their own post.
    canDelete: async (c, _, ctx) => {
      if (sameId(c.author, ctx.userId)) return true;
      const post = await ctx.loaders.post.load(c.post);
      return Boolean(post && sameId(post.author, ctx.userId));
    },
  },

  DeletedComment: {
    post: (d, _, ctx) => ctx.loaders.post.load(d.postId),
  },

  Query: {
    comments: async (_, { postId, cursor, limit }, ctx) => {
      requireUser(ctx);
      const post = toObjectId(postId, 'Post');
      const { items, nextCursor } = await paginate(Comment, { post }, { cursor, limit }, { defaultLimit: 10, maxLimit: 50 });
      return { comments: items, nextCursor };
    },
  },

  Mutation: {
    addComment: async (_, { postId, body }, ctx) => {
      const me = requireUser(ctx);
      const text = commentBody(body);
      const post = await Post.findById(toObjectId(postId, 'Post')).lean();
      if (!post) throw notFound('Post');
      if (!(await canComment(ctx, post.author))) {
        const author = await ctx.loaders.user.load(post.author);
        throw forbidden(
          `You can comment on ${author?.name ?? 'this person'}'s posts once one of you follows the other`,
        );
      }
      const comment = await Comment.create({ post: post._id, author: me, body: text });
      await Post.updateOne({ _id: post._id }, { $inc: { commentCount: 1 } });
      ctx.loaders.post.clear(post._id);
      return comment.toObject();
    },

    updateComment: async (_, { id, body }, ctx) => {
      const me = requireUser(ctx);
      const text = commentBody(body);
      const comment = await Comment.findById(toObjectId(id, 'Comment')).lean();
      if (!comment) throw notFound('Comment');
      if (!sameId(comment.author, me)) throw forbidden('You can only edit your own comments');
      if (comment.body === text) return comment;
      return Comment.findOneAndUpdate(
        { _id: comment._id, author: me },
        { $set: { body: text, editedAt: new Date() } },
        { returnDocument: 'after' },
      ).lean();
    },

    deleteComment: async (_, { id }, ctx) => {
      const me = requireUser(ctx);
      const comment = await Comment.findById(toObjectId(id, 'Comment')).lean();
      if (!comment) throw notFound('Comment');
      const post = await Post.findById(comment.post, { author: 1 }).lean();
      if (!sameId(comment.author, me) && !(post && sameId(post.author, me))) {
        throw forbidden('You can only delete your own comments');
      }
      const { deletedCount } = await Comment.deleteOne({ _id: comment._id });
      if (deletedCount) {
        await Post.updateOne({ _id: comment.post, commentCount: { $gt: 0 } }, { $inc: { commentCount: -1 } });
      }
      ctx.loaders.post.clear(comment.post);
      if (!post) throw notFound('Post');
      return { id: String(comment._id), postId: comment.post };
    },
  },
};
