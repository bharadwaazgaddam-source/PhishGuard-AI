import apiClient from './client';

/**
 * Register a new user account via the backend API gateway.
 * @param {{ name?: string, email: string, password: string }} payload
 */
export async function register(payload) {
  const { data } = await apiClient.post('/auth/register', payload);
  return data;
}

/**
 * Authenticate an existing user via the backend API gateway.
 * @param {{ email: string, password: string }} payload
 */
export async function login(payload) {
  const { data } = await apiClient.post('/auth/login', payload);
  return data;
}

/**
 * End the current authenticated session on the backend.
 */
export async function logout() {
  const { data } = await apiClient.post('/auth/logout');
  return data;
}

/**
 * Retrieve the currently authenticated user's profile from the backend.
 */
export async function getCurrentUser() {
  const { data } = await apiClient.get('/auth/me');
  return data;
}
