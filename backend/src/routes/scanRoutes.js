import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';

export const MAX_EML_UPLOAD_BYTES = 5 * 1024 * 1024;

export function createScanRouter({
  scanController,
  chatController = null,
  authenticate,
  originGuard,
  rateLimitWindowMs = 900000,
  scanRateLimitMax = 30,
  aiRateLimitMax = 20,
}) {
  const router = Router();

  const scanLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    max: scanRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        status: 429,
        code: 'SCAN_RATE_LIMIT_EXCEEDED',
        message: 'Too many scan requests, please try again later.',
        details: null,
      });
    },
  });

  const aiLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    max: aiRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        status: 429,
        code: 'AI_RATE_LIMIT_EXCEEDED',
        message: 'Too many AI requests, please try again later.',
        details: null,
      });
    },
  });

  const uploadEml = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_EML_UPLOAD_BYTES,
      files: 1,
    },
  });

  router.use(authenticate);

  router.post('/url', scanLimiter, originGuard, scanController.scanUrl);
  router.post('/text', scanLimiter, originGuard, scanController.scanText);
  router.post(
    '/eml',
    scanLimiter,
    originGuard,
    uploadEml.single('file'),
    scanController.scanEml,
  );
  router.get('/', scanController.listScans);
  router.get('/:id', scanController.getScan);
  if (chatController) {
    router.post('/:id/explain', aiLimiter, originGuard, chatController.explainScan);
  }
  router.delete('/:id', originGuard, scanController.deleteScan);

  return router;
}
