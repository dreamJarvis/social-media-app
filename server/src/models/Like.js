import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const likeSchema = new Schema(
  {
    post: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

likeSchema.index({ post: 1, user: 1 }, { unique: true });
likeSchema.index({ user: 1 });

export const Like = model('Like', likeSchema);
