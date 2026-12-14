import { describe, expect, it } from 'vitest';
import apiClient, { normalizeApiError } from './client';

describe('apiClient', () => {
  it('configures Axios baseURL to /api/v1 without fake auth headers', () => {
    expect(apiClient.defaults.baseURL).toBe('/api/v1');
    expect(apiClient.defaults.withCredentials).toBe(true);
    expect(apiClient.defaults.headers.common?.Authorization).toBeUndefined();
  });

  it('normalizes generic errors cleanly', () => {
    const normalized = normalizeApiError(new Error('Network down'));
    expect(normalized).toEqual({
      status: null,
      code: 'UNKNOWN_ERROR',
      message: 'Network down',
      details: null,
    });
  });
});
