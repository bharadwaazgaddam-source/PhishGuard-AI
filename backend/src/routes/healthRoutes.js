import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.js';

/**
 * Create health check router returning service and safe database status.
 * Never exposes environment variables, connection strings, or secrets.
 */
export function createHealthRouter({ checkDbStatus = getDatabaseStatus } = {}) {
  const router = Router();

  router.get('/health', (_req, res) => {
    const dbStatus = checkDbStatus();
    const isHealthy = dbStatus === 'connected';

    res.status(isHealthy ? 200 : 503).json({
      status: isHealthy ? 'ok' : 'unavailable',
      service: 'phishguard-ai-backend',
      database: dbStatus,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
