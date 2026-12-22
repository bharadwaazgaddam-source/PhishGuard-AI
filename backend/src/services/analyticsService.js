import mongoose from 'mongoose';
import { AppError } from '../middleware/errorHandler.js';
import Scan from '../models/Scan.js';

function createDefaultAnalyticsRepository() {
  return {
    async getSummaryForUser(userId) {
      try {
        const ownerId = new mongoose.Types.ObjectId(userId);
        const [agg] = await Scan.aggregate([
          { $match: { userId: ownerId } },
          {
            $group: {
              _id: null,
              totalScans: { $sum: 1 },
              urlScanCount: {
                $sum: { $cond: [{ $eq: ['$sourceType', 'url'] }, 1, 0] },
              },
              emailScanCount: {
                $sum: { $cond: [{ $in: ['$sourceType', ['text', 'eml']] }, 1, 0] },
              },
              phishingCount: {
                $sum: { $cond: [{ $eq: ['$verdict', 'PHISHING'] }, 1, 0] },
              },
              suspiciousCount: {
                $sum: { $cond: [{ $eq: ['$verdict', 'SUSPICIOUS'] }, 1, 0] },
              },
              safeCount: {
                $sum: { $cond: [{ $eq: ['$verdict', 'SAFE'] }, 1, 0] },
              },
              unknownCount: {
                $sum: { $cond: [{ $eq: ['$verdict', 'UNKNOWN'] }, 1, 0] },
              },
              avgRiskScore: { $avg: '$riskScore' },
            },
          },
        ]);

        if (!agg) {
          return {
            totalScans: 0,
            urlScanCount: 0,
            emailScanCount: 0,
            phishingCount: 0,
            suspiciousCount: 0,
            safeCount: 0,
            unknownCount: 0,
            avgRiskScore: null,
          };
        }

        return {
          totalScans: agg.totalScans,
          urlScanCount: agg.urlScanCount,
          emailScanCount: agg.emailScanCount,
          phishingCount: agg.phishingCount,
          suspiciousCount: agg.suspiciousCount,
          safeCount: agg.safeCount,
          unknownCount: agg.unknownCount,
          avgRiskScore:
            typeof agg.avgRiskScore === 'number'
              ? Math.round(agg.avgRiskScore)
              : null,
        };
      } catch {
        throw new AppError(
          503,
          'DATABASE_UNAVAILABLE',
          'Unable to compute analytics summary from database.',
        );
      }
    },

    async getTrendsForUser(userId, days = 7) {
      try {
        const ownerId = new mongoose.Types.ObjectId(userId);
        const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        const rows = await Scan.aggregate([
          { $match: { userId: ownerId, createdAt: { $gte: since } } },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
              safe: { $sum: { $cond: [{ $eq: ['$verdict', 'SAFE'] }, 1, 0] } },
              suspicious: {
                $sum: { $cond: [{ $eq: ['$verdict', 'SUSPICIOUS'] }, 1, 0] },
              },
              phishing: {
                $sum: { $cond: [{ $eq: ['$verdict', 'PHISHING'] }, 1, 0] },
              },
            },
          },
          { $sort: { _id: 1 } },
        ]);

        return rows.map((r) => ({
          date: r._id,
          safe: r.safe,
          suspicious: r.suspicious,
          phishing: r.phishing,
        }));
      } catch {
        throw new AppError(
          503,
          'DATABASE_UNAVAILABLE',
          'Unable to compute analytics trends from database.',
        );
      }
    },
  };
}

export function createAnalyticsService({
  mlClient,
  analyticsRepository = createDefaultAnalyticsRepository(),
}) {
  async function getSummary(userId) {
    return analyticsRepository.getSummaryForUser(userId);
  }

  async function getTrends(userId, days = 7) {
    return analyticsRepository.getTrendsForUser(userId, days);
  }

  async function getModelMetrics() {
    const health = await mlClient.getHealth();
    return {
      serviceStatus: health.serviceStatus || 'unavailable',
      modelAvailable: Boolean(health.modelAvailable),
      modelVersion: health.modelVersion ?? null,
      modelMetadata: health.modelMetadata ?? null,
    };
  }

  return {
    getSummary,
    getTrends,
    getModelMetrics,
  };
}
