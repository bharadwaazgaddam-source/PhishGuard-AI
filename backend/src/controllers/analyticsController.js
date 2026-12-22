import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';

const trendsQuerySchema = z.object({
  range: z.enum(['7d', '14d', '30d']).default('7d'),
});

export function createAnalyticsController({ analyticsService }) {
  async function getSummary(req, res, next) {
    try {
      const summary = await analyticsService.getSummary(req.user.id);
      res.status(200).json({ summary });
    } catch (err) {
      next(err);
    }
  }

  async function getTrends(req, res, next) {
    try {
      const parsed = trendsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid trends range parameter.');
      }
      const days = parsed.data.range === '30d' ? 30 : parsed.data.range === '14d' ? 14 : 7;
      const trends = await analyticsService.getTrends(req.user.id, days);
      res.status(200).json({ trends });
    } catch (err) {
      next(err);
    }
  }

  async function getModelMetrics(_req, res, next) {
    try {
      const metrics = await analyticsService.getModelMetrics();
      res.status(200).json(metrics);
    } catch (err) {
      next(err);
    }
  }

  return {
    getSummary,
    getTrends,
    getModelMetrics,
  };
}
