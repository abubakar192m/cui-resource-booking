import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDb, disconnectDb } from './config/db.js';
import { closeRedis, createPubSubClients, waitForRedis } from './config/redis.js';
import { closeSocket, initSocket } from './realtime/socket.js';
import { logger } from './utils/logger.js';

export async function buildServer() {
  const app = createApp();
  const httpServer = http.createServer(app);

  let pubSub = {};
  if (await waitForRedis()) {
    pubSub = await createPubSubClients();
  } else {
    logger.warn('Redis not reachable: Socket.IO uses the in-memory adapter (single instance only)');
  }
  initSocket(httpServer, pubSub);

  const close = async () => {
    await closeSocket();
    await new Promise((resolve) => httpServer.close(() => resolve()));
    // close() lets the adapter's pending (un)subscribe replies arrive; destroy() would reject them.
    await Promise.allSettled([pubSub.pubClient?.close(), pubSub.subClient?.close()]);
  };
  return { app, httpServer, close };
}

async function main() {
  await connectDb();
  const { httpServer, close } = await buildServer();
  httpServer.listen(env.port, () => {
    logger.info(`API listening on http://localhost:${env.port}/api  (docs: /api/docs)`);
  });

  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down`);
    await close();
    await disconnectDb();
    closeRedis();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    logger.error({ err }, 'failed to start server');
    process.exit(1);
  });
}
