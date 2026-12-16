import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import { config } from './config.js';
import { unauthenticated } from './errors.js';

export function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });
}

/**
 * Reads "Authorization: Bearer <jwt>".
 * Returns { userId } for a valid token, { userId: null, tokenInvalid } otherwise.
 */
export function authenticate(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return { userId: null, tokenInvalid: false };
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    if (!mongoose.isObjectIdOrHexString(payload.sub)) return { userId: null, tokenInvalid: true };
    return { userId: String(payload.sub), tokenInvalid: false };
  } catch {
    return { userId: null, tokenInvalid: true };
  }
}

/** Resolver guard: returns the viewer's id or throws UNAUTHENTICATED. */
export function requireUser(ctx) {
  if (!ctx.userId) {
    throw unauthenticated(ctx.tokenInvalid ? 'Your session has expired, please log in again' : undefined);
  }
  return ctx.userId;
}

/** Express guard for REST routes (image upload). */
export function requireUserMiddleware(req, res, next) {
  const { userId } = authenticate(req);
  if (!userId) return res.status(401).json({ error: 'You need to log in first' });
  req.userId = userId;
  next();
}
