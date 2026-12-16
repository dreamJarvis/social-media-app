import { assertProductionConfig, config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { createApp } from './app.js';
import { cleanupOrphanImages } from './images.js';

async function main() {
  assertProductionConfig();
  await connectDb();
  const { app, apollo } = await createApp();

  const server = app.listen(config.port, (err) => {
    if (err) throw err;
    console.log(`[server] listening on http://localhost:${config.port} (GraphQL at /graphql)`);
  });

  // Remove uploaded images that were never attached to a post or profile.
  const sweep = () =>
    cleanupOrphanImages()
      .then((n) => n && console.log(`[images] removed ${n} unused upload(s)`))
      .catch((err) => console.error('[images] cleanup failed', err));
  setTimeout(sweep, 30_000).unref();
  setInterval(sweep, 60 * 60 * 1000).unref();

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] ${signal} received, shutting down`);
    const force = setTimeout(() => process.exit(1), 10_000);
    force.unref();
    server.close();
    await apollo.stop().catch(() => {});
    await disconnectDb().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[server] failed to start:', err);
  process.exit(1);
});
