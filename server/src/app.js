import fs from 'node:fs';
import path from 'node:path';

import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@as-integrations/express5';

import { config } from './config.js';
import { authenticate } from './auth.js';
import { imagesRouter } from './images.js';
import { typeDefs } from './graphql/typeDefs.js';
import { resolvers } from './graphql/resolvers/index.js';
import { createLoaders } from './graphql/loaders.js';

const EXPECTED_ERROR_CODES = new Set([
  'BAD_USER_INPUT',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'GRAPHQL_VALIDATION_FAILED',
  'GRAPHQL_PARSE_FAILED',
  'BAD_REQUEST',
  'PERSISTED_QUERY_NOT_FOUND',
]);

function formatError(formatted, error) {
  const code = formatted.extensions?.code;
  if (!EXPECTED_ERROR_CODES.has(code)) {
    console.error('[graphql] unexpected error:', error);
    if (config.isProd) {
      return { message: 'Something went wrong. Please try again.', extensions: { code: 'INTERNAL_SERVER_ERROR' } };
    }
  }
  return formatted;
}

const graphqlRateLimitResponse = (message) => ({
  errors: [{ message, extensions: { code: 'RATE_LIMITED' } }],
});

/** Builds the Express app with GraphQL at /graphql and REST image routes at /api. */
export async function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');

  // Security headers for every response; the CSP is added only for the web app below.
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      // HSTS only makes sense once served over HTTPS (production).
      strictTransportSecurity: config.httpsOnly,
    }),
  );
  app.use(compression());

  // Only needed when the client is hosted on another origin (see CORS_ORIGINS).
  const corsMiddleware = cors({ origin: config.corsOrigins, maxAge: 600 });

  // ---- REST: health check + images --------------------------------------
  app.use('/api', corsMiddleware);
  app.get('/api/health', (req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({ ok: dbUp, db: dbUp ? 'up' : 'down' });
  });
  app.use('/api', imagesRouter());
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // ---- GraphQL -----------------------------------------------------------
  const apollo = new ApolloServer({
    typeDefs,
    resolvers,
    introspection: !config.isProd,
    includeStacktraceInErrorResponses: !config.isProd && !config.isTest,
    formatError,
  });
  await apollo.start();

  const generalLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: config.isTest ? 100_000 : 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: graphqlRateLimitResponse('Too many requests, please slow down'),
  });
  // Brute-force protection for login / sign-up.
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.isTest ? 100_000 : 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => !/\b(login|register)\s*\(/.test(String(req.body?.query ?? '')),
    message: graphqlRateLimitResponse('Too many login attempts. Please wait a few minutes and try again.'),
  });

  app.use(
    '/graphql',
    corsMiddleware,
    express.json({ limit: '200kb' }),
    generalLimiter,
    authLimiter,
    expressMiddleware(apollo, {
      context: async ({ req }) => {
        const { userId, tokenInvalid } = authenticate(req);
        return { userId, tokenInvalid, loaders: createLoaders(userId) };
      },
    }),
  );

  // ---- Web app (built React client) --------------------------------------
  const indexHtml = path.join(config.clientDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(
      helmet.contentSecurityPolicy({
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: config.httpsOnly ? [] : null,
        },
      }),
    );
    // Vite emits content-hashed file names under /assets, safe to cache forever.
    app.use('/assets', express.static(path.join(config.clientDist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
    // Client-side routing: every other GET returns the app shell.
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.set('Cache-Control', 'no-cache');
      res.sendFile(indexHtml);
    });
  } else {
    app.get('/', (req, res) =>
      res.type('text').send('Pingle API is running. GraphQL endpoint: /graphql. Run "npm run build" to serve the web app here.'),
    );
  }

  // ---- Errors --------------------------------------------------------------
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error('[http] error:', err);
    if (res.headersSent) return res.destroy(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong' : err.message });
  });

  return { app, apollo };
}
