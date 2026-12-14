import axios from 'axios';

const DEFAULT_API_BASE_URL = '/api/v1';

/**
 * Resolve the configured API base URL, defaulting to the Vite proxy path `/api/v1`.
 * @returns {string}
 */
export function resolveApiBaseUrl() {
  const configured = import.meta.env?.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  return DEFAULT_API_BASE_URL;
}

/**
 * Normalize Axios or network errors into a consistent UI-safe object.
 * @param {unknown} error
 * @returns {{ status: number | null, code: string, message: string, details: unknown }}
 */
export function normalizeApiError(error) {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? null;
    const data = error.response?.data;
    const message =
      (typeof data?.message === 'string' && data.message) ||
      (typeof data?.error === 'string' && data.error) ||
      error.message ||
      'Request failed';

    return {
      status,
      code: data?.code || error.code || 'API_ERROR',
      message,
      details: data?.details ?? null,
    };
  }

  return {
    status: null,
    code: 'UNKNOWN_ERROR',
    message: error instanceof Error ? error.message : 'An unexpected error occurred',
    details: null,
  };
}

/**
 * Shared Axios instance for all PhishGuard-AI backend requests.
 * Authentication is handled via backend-issued credentials/cookies when configured;
 * this client never fabricates or injects mock JWTs.
 */
const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 30000,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(normalizeApiError(error)),
);

export default apiClient;
