import type { Response } from 'express';
import { getDatabaseHealth } from '../config/db.js';
import { cacheManager } from '../config/redis.js';
import type { AuthenticatedRequest } from '../types/contracts.js';
import { sendSuccess } from '../utils/http.js';

export function getHealth(_req: AuthenticatedRequest, res: Response): void {
  const database = getDatabaseHealth();
  const status = database.connected ? 'ok' : 'degraded';

  res.setHeader('Cache-Control', 'no-store');
  sendSuccess(
    res,
    {
      status,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      database,
      cache: {
        mode: cacheManager.getMode(),
        connected: true,
      },
    },
    { statusCode: database.connected ? 200 : 503 }
  );
}
