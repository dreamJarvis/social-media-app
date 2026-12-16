import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';

import { config } from './config.js';
import { requireUserMiddleware } from './auth.js';
import { badInput } from './errors.js';

/*
 * Images are stored in MongoDB GridFS (bucket "images"), so posts, users and
 * photos all live in the same database and survive redeploys of the
 * (stateless) app server.
 *
 * Lifecycle: an upload starts "unattached". When a post / avatar / cover
 * references it, it is atomically claimed (metadata.attached = true), which
 * also stops one image from being attached twice. Unclaimed uploads older
 * than a day are swept by cleanupOrphanImages().
 */

const BUCKET = 'images';
const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET });
const filesCollection = () => mongoose.connection.db.collection(`${BUCKET}.files`);

/** Detects the image type from magic bytes; never trusts the client's Content-Type. */
export function sniffImageType(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 6).toString('ascii') === 'GIF87a' || buf.subarray(0, 6).toString('ascii') === 'GIF89a')
    return 'image/gif';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP')
    return 'image/webp';
  return null;
}

export async function saveImage(buffer, { owner, contentType, filename = 'image' }) {
  const upload = bucket().openUploadStream(filename, {
    metadata: { owner: new mongoose.Types.ObjectId(String(owner)), contentType, attached: false },
  });
  await new Promise((resolve, reject) => {
    upload.once('finish', resolve);
    upload.once('error', reject);
    upload.end(buffer);
  });
  return upload.id;
}

/**
 * Atomically marks an uploaded image as used. Only the uploader can claim it,
 * and only once. Throws BAD_USER_INPUT otherwise.
 */
export async function claimImage(imageId, ownerId) {
  if (!mongoose.isObjectIdOrHexString(imageId)) throw badInput('Invalid image');
  const _id = new mongoose.Types.ObjectId(String(imageId));
  const res = await filesCollection().updateOne(
    { _id, 'metadata.owner': new mongoose.Types.ObjectId(String(ownerId)), 'metadata.attached': { $ne: true } },
    { $set: { 'metadata.attached': true } },
  );
  if (res.matchedCount !== 1) throw badInput('Image not found or already used. Please upload it again.');
  return _id;
}

export async function deleteImage(imageId) {
  if (!imageId) return;
  try {
    await bucket().delete(new mongoose.Types.ObjectId(String(imageId)));
  } catch (err) {
    // Already gone: nothing to do.
    if (!/FileNotFound|File not found/i.test(String(err?.message))) console.error('[images] delete failed', err);
  }
}

export async function cleanupOrphanImages(maxAgeMs = 24 * 60 * 60 * 1000) {
  const cutoff = new Date(Date.now() - maxAgeMs);
  const orphans = await filesCollection()
    .find({ 'metadata.attached': { $ne: true }, uploadDate: { $lt: cutoff } }, { projection: { _id: 1 } })
    .toArray();
  for (const f of orphans) await deleteImage(f._id);
  return orphans.length;
}

export const imageUrl = (id) => (id ? `/api/images/${id}` : null);

export function imagesRouter() {
  const router = express.Router();

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxUploadBytes, files: 1, fields: 5 },
  });

  const uploadLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: config.isTest ? 1000 : 40,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many uploads, please try again in a few minutes' },
  });

  router.post('/uploads', uploadLimiter, requireUserMiddleware, upload.single('image'), async (req, res, next) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'Attach an image in the "image" field' });
      const contentType = sniffImageType(req.file.buffer);
      if (!contentType) return res.status(415).json({ error: 'Only JPEG, PNG, GIF and WebP images are allowed' });
      const id = await saveImage(req.file.buffer, {
        owner: req.userId,
        contentType,
        filename: (req.file.originalname || 'image').slice(0, 100),
      });
      res.status(201).json({ id: String(id), url: imageUrl(id) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/images/:id', async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.isObjectIdOrHexString(id)) return res.status(404).end();
      const _id = new mongoose.Types.ObjectId(id);
      const file = await filesCollection().findOne({ _id });
      if (!file) return res.status(404).end();

      const etag = `"${id}"`;
      res.set({
        'Content-Type': file.metadata?.contentType || 'application/octet-stream',
        'Content-Length': String(file.length),
        // Image ids are never reused, so the bytes behind a URL never change.
        'Cache-Control': 'public, max-age=31536000, immutable',
        ETag: etag,
        // Allow the client to embed images when hosted on a different origin.
        'Cross-Origin-Resource-Policy': 'cross-origin',
      });
      if (req.headers['if-none-match'] === etag) return res.status(304).end();

      bucket()
        .openDownloadStream(_id)
        .on('error', (err) => (res.headersSent ? res.destroy(err) : next(err)))
        .pipe(res);
    } catch (err) {
      next(err);
    }
  });

  // Multer / upload errors -> JSON
  router.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? `Image is too large (max ${Math.round(config.maxUploadBytes / 1024 / 1024)} MB)`
          : err.message;
      return res.status(status).json({ error: message });
    }
    next(err);
  });

  return router;
}
