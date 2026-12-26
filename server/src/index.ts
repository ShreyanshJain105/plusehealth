import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { cacheManager } from './config/redis.js';
import { User } from './models/index.js';
import { sweepExpiredHolds } from './services/scheduling.service.js';
import { sweepExpiredMeetingLinks } from './services/video.service.js';

let isShuttingDown = false;

async function bootstrap(): Promise<void> {
  await connectDatabase();
  await cacheManager.initialize();

  if (env.AUTO_SEED_ON_EMPTY) {
    const existingUsers = await User.countDocuments();
    if (existingUsers === 0) {
      console.info('[PulseHealth] Empty database detected — running initial catalog seed...');
      const { populatePulseHealthData } = await import('./scripts/seed.js');
      await populatePulseHealthData({ reset: false });
    }
  }

  await Promise.all([sweepExpiredHolds(), sweepExpiredMeetingLinks()]).catch(() => undefined);

  const app = createApp();

  const holdSweepInterval = setInterval(() => {
    if (isShuttingDown || mongoose.connection.readyState !== 1) return;

    void sweepExpiredHolds().catch((err) => {
      console.warn(
        '[Scheduler] Failed to sweep expired slot holds:',
        err instanceof Error ? err.message : String(err)
      );
    });
    void sweepExpiredMeetingLinks()
      .then((removedCount) => {
        if (removedCount > 0) {
          console.info(
            `[VideoScheduler] Auto-removed ${removedCount} expired consultation video link(s).`
          );
        }
      })
      .catch((err) => {
        console.warn(
          '[VideoScheduler] Failed to sweep expired video call links:',
          err instanceof Error ? err.message : String(err)
        );
      });
  }, 30_000);
  holdSweepInterval.unref();

  const server = app.listen(env.PORT, () => {
    console.info(
      `[PulseHealth] API server listening on http://localhost:${env.PORT} (${env.NODE_ENV})`
    );
  });

  const gracefulShutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.info(`[PulseHealth] Received ${signal}. Closing server gracefully...`);
    clearInterval(holdSweepInterval);

    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });

    await cacheManager.shutdown();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void gracefulShutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void gracefulShutdown('SIGTERM');
  });
}

bootstrap().catch((err) => {
  console.error('[PulseHealth] Fatal startup failure:', err);
  process.exit(1);
});
