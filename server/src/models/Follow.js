import mongoose from 'mongoose';

const { Schema, model } = mongoose;

// One document per directed edge: `follower` follows `following`.
const followSchema = new Schema(
  {
    follower: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    following: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

followSchema.index({ follower: 1, following: 1 }, { unique: true });
followSchema.index({ following: 1, _id: -1 });
followSchema.index({ follower: 1, _id: -1 });

export const Follow = model('Follow', followSchema);
