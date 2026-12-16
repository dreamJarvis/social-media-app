import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const commentSchema = new Schema(
  {
    post: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true },
    editedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

commentSchema.index({ post: 1, _id: -1 });

export const Comment = model('Comment', commentSchema);
