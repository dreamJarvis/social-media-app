import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const userSchema = new Schema(
  {
    // Handle used in URLs (/u/:username); stored lowercase so lookups are case-insensitive.
    username: { type: String, required: true, trim: true, lowercase: true, unique: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    bio: { type: String, default: '' },
    // GridFS file ids (bucket "images")
    avatar: { type: Schema.Types.ObjectId, default: null },
    cover: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true },
);

export const User = model('User', userSchema);
