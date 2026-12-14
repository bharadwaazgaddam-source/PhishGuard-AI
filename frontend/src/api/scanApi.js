import apiClient from './client';

/**
 * Submit raw email text/headers for deterministic phishing analysis.
 * @param {{ subject?: string, sender?: string, body: string, rawHeaders?: string }} payload
 */
export async function scanText(payload) {
  const { data } = await apiClient.post('/scans/text', payload);
  return data;
}

/**
 * Upload an `.eml` file for in-memory MIME parsing and inspection on the backend.
 * Files are never executed locally or on the server.
 * @param {File} file
 */
export async function scanEmlFile(file) {
  const formData = new FormData();
  formData.append('file', file);

  const { data } = await apiClient.post('/scans/eml', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return data;
}

/**
 * Submit a URL string for passive backend inspection.
 * Zero-execution policy: the frontend never fetches, crawls, or renders the URL.
 * @param {{ url: string }} payload
 */
export async function scanUrl(payload) {
  const { data } = await apiClient.post('/scans/url', payload);
  return data;
}

/**
 * Fetch paginated scan history records.
 * @param {{ page?: number, limit?: number, verdict?: string, search?: string }} [params]
 */
export async function getScans(params = {}) {
  const { data } = await apiClient.get('/scans', { params });
  return data;
}

/**
 * Fetch full details for a single scan record.
 * @param {string} scanId
 */
export async function getScanById(scanId) {
  const { data } = await apiClient.get(`/scans/${encodeURIComponent(scanId)}`);
  return data;
}

/**
 * Delete a scan record by ID.
 * @param {string} scanId
 */
export async function deleteScan(scanId) {
  const { data } = await apiClient.delete(`/scans/${encodeURIComponent(scanId)}`);
  return data;
}

/**
 * Download a generated PDF threat report for a scan.
 * @param {string} scanId
 * @returns {Promise<Blob>}
 */
export async function downloadScanReport(scanId) {
  const { data } = await apiClient.get(`/scans/${encodeURIComponent(scanId)}/report`, {
    responseType: 'blob',
  });
  return data;
}
