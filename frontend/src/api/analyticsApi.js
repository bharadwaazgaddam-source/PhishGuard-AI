import apiClient from './client';

/**
 * Fetch high-level threat detection summary metrics.
 * @param {{ range?: string }} [params]
 */
export async function getSummary(params = {}) {
  const { data } = await apiClient.get('/analytics/summary', { params });
  return data;
}

/**
 * Fetch time-series scan and verdict trend data.
 * @param {{ range?: string, interval?: string }} [params]
 */
export async function getTrends(params = {}) {
  const { data } = await apiClient.get('/analytics/trends', { params });
  return data;
}

/**
 * Fetch evaluated ML model metrics (precision, recall, F1, confusion matrix).
 */
export async function getModelMetrics() {
  const { data } = await apiClient.get('/analytics/model-metrics');
  return data;
}
