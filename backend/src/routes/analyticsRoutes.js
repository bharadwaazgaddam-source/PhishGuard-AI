import { Router } from 'express';

export function createAnalyticsRouter({ analyticsController, authenticate }) {
  const router = Router();

  router.use(authenticate);

  router.get('/summary', analyticsController.getSummary);
  router.get('/trends', analyticsController.getTrends);
  router.get('/model-metrics', analyticsController.getModelMetrics);

  return router;
}
