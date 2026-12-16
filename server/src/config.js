import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Local development convenience: read a .env file if present. Real environment
// variables (as set by the hosting provider) always take precedence.
for (const file of [path.join(repoRoot, '.env'), path.join(repoRoot, 'server', '.env')]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

const env = process.env;
const isProd = env.NODE_ENV === 'production';
const isTest = env.NODE_ENV === 'test';

export const config = {
  isProd,
  isTest,
  port: Number(env.PORT) || 5000,
  mongoUri: env.MONGODB_URI || '',
  jwtSecret: env.JWT_SECRET || (isProd ? '' : 'dev-only-insecure-secret-change-me-in-production'),
  jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
  // Comma-separated list of browser origins allowed to call the API when the
  // client is hosted on a different domain (e.g. https://pingle.vercel.app).
  corsOrigins: (env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
  clientDist: env.CLIENT_DIST || path.join(repoRoot, 'client', 'dist'),
  maxUploadBytes: Math.round((Number(env.MAX_UPLOAD_MB) || 5) * 1024 * 1024),
  // Send HSTS and upgrade-insecure-requests. Off for plain-HTTP setups (e.g. docker compose on localhost).
  httpsOnly: env.HTTPS_ONLY !== undefined ? env.HTTPS_ONLY === 'true' : isProd,
  // Number of reverse proxies in front of the app (Render, Railway, Fly... = 1).
  trustProxy: env.TRUST_PROXY !== undefined ? Number(env.TRUST_PROXY) : isProd ? 1 : 0,
};

export function assertProductionConfig() {
  if (!config.isProd) return;
  const problems = [];
  if (!config.mongoUri) problems.push('MONGODB_URI is not set');
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    problems.push('JWT_SECRET must be set to a random string of at least 32 characters');
  }
  if (problems.length) {
    throw new Error(`Invalid production configuration:\n - ${problems.join('\n - ')}`);
  }
}
