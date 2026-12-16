import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const postSchema = new Schema(
  {
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, default: '' },
    image: { type: Schema.Types.ObjectId, default: null }, // GridFS file id
    // Set when this post is a share of another post. Always points at the
    // original post, never at another share.
    sharedPost: { type: Schema.Types.ObjectId, ref: 'Post', default: null },
    // Denormalised counters, kept in sync with $inc.
    likeCount: { type: Number, default: 0, min: 0 },
    commentCount: { type: Number, default: 0, min: 0 },
    shareCount: { type: Number, default: 0, min: 0 },
    editedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Feeds are paginated newest-first by _id (ObjectIds are time ordered).
postSchema.index({ author: 1, _id: -1 });
postSchema.index({ sharedPost: 1 });

export const Post = model('Post', postSchema);
