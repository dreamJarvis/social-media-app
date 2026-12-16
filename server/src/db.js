import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';

import { config, repoRoot } from './config.js';
import { User } from './models/User.js';
import { Post } from './models/Post.js';
import { Comment } from './models/Comment.js';
import { Like } from './models/Like.js';
import { Follow } from './models/Follow.js';

let embedded = null;

/**
 * Connects to MongoDB. Without MONGODB_URI (development only) an embedded
 * MongoDB is started with its data kept in ./.data/mongo, so the app runs
 * with zero setup. Production always requires a real MONGODB_URI.
 */
export async function connectDb(uri = config.mongoUri) {
  if (!uri) {
    if (config.isProd) throw new Error('MONGODB_URI is required in production');
    const { MongoMemoryServer } = await import('mongodb-memory-server-core');
    const dbPath = path.join(repoRoot, '.data', 'mongo');
    fs.mkdirSync(dbPath, { recursive: true });
    embedded = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger' } });
    uri = embedded.getUri('pingle');
    console.log(`[db] MONGODB_URI not set: using embedded MongoDB (data in ${dbPath})`);
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });
  // Make sure unique indexes exist before we accept traffic.
  await Promise.all([User, Post, Comment, Like, Follow].map((m) => m.init()));
  console.log(`[db] connected to MongoDB database "${mongoose.connection.name}"`);
}

export async function disconnectDb() {
  await mongoose.disconnect();
  if (embedded) await embedded.stop();
  embedded = null;
}
