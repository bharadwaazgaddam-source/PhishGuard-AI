import axios from 'axios';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Create an internal HTTP client communicating strictly with the FastAPI ML service.
 * Never fetches user-submitted URLs directly.
 */
export function createMlClient({
  baseUrl = 'http://127.0.0.1:8000',
  internalApiKey,
  timeoutMs = 10000,
  httpClient = null,
} = {}) {
  const client =
    httpClient ||
    axios.create({
      baseURL: baseUrl.replace(/\/+$/, ''),
      timeout: timeoutMs,
      maxBodyLength: 6 * 1024 * 1024,
      maxContentLength: 6 * 1024 * 1024,
    });

  function authHeaders() {
    if (!internalApiKey) {
      throw new AppError(
        503,
        'ML_SERVICE_UNAVAILABLE',
        'Internal ML service key is not configured.',
      );
    }
    return { 'X-Internal-API-Key': internalApiKey };
  }

  function handleClientError(err) {
    if (err instanceof AppError) throw err;

    if (axios.isAxiosError(err)) {
      const status = err.response?.status;
      if (status === 413) {
        throw new AppError(
          413,
          'PAYLOAD_TOO_LARGE',
          'Uploaded email exceeds the 5 MiB maximum allowed size.',
        );
      }
      if (status === 400 || status === 422) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          err.response?.data?.detail || 'Invalid input for security analysis.',
        );
      }
    }

    throw new AppError(
      503,
      'ML_SERVICE_UNAVAILABLE',
      'Security analysis service is currently unavailable.',
    );
  }

  async function analyzeUrl(url) {
    try {
      const { data } = await client.post(
        '/internal/v1/analyze/url',
        { url },
        { headers: authHeaders() },
      );
      if (!data || typeof data !== 'object' || !data.url_analysis) {
        throw new AppError(
          503,
          'ML_SERVICE_UNAVAILABLE',
          'Malformed response from security analysis service.',
        );
      }
      return data;
    } catch (err) {
      return handleClientError(err);
    }
  }

  async function analyzeText({ subject, sender, body, rawHeaders }) {
    try {
      const { data } = await client.post(
        '/internal/v1/analyze/text',
        {
          subject: subject || null,
          sender: sender || null,
          body,
          raw_headers: rawHeaders || null,
        },
        { headers: authHeaders() },
      );
      if (!data || typeof data !== 'object' || !data.auth_analysis) {
        throw new AppError(
          503,
          'ML_SERVICE_UNAVAILABLE',
          'Malformed response from security analysis service.',
        );
      }
      return data;
    } catch (err) {
      return handleClientError(err);
    }
  }

  async function analyzeEml(emlBuffer) {
    try {
      const { data } = await client.post('/internal/v1/analyze/eml', emlBuffer, {
        headers: {
          ...authHeaders(),
          'Content-Type': 'message/rfc822',
        },
      });
      if (!data || typeof data !== 'object' || !data.mime_analysis || !data.auth_analysis) {
        throw new AppError(
          503,
          'ML_SERVICE_UNAVAILABLE',
          'Malformed response from security analysis service.',
        );
      }
      return data;
    } catch (err) {
      return handleClientError(err);
    }
  }

  async function getHealth() {
    try {
      const { data } = await client.get('/health');
      if (!data || typeof data !== 'object') {
        return { available: false };
      }
      return {
        available: true,
        serviceStatus: data.status || 'degraded',
        modelAvailable: Boolean(data.model_available),
        modelVersion: data.model_version ?? null,
        modelMetadata: data.model_metadata ?? null,
      };
    } catch {
      return {
        available: false,
        serviceStatus: 'unavailable',
        modelAvailable: false,
        modelVersion: null,
        modelMetadata: null,
      };
    }
  }

  return {
    analyzeUrl,
    analyzeText,
    analyzeEml,
    getHealth,
  };
}
