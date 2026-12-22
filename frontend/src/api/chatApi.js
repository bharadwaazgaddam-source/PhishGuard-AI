import apiClient from './client';

/**
 * Request an AI-generated threat explanation for a persisted scan owned by the user.
 * @param {string} scanId
 */
export async function explainScan(scanId) {
  const { data } = await apiClient.post(
    `/scans/${encodeURIComponent(scanId)}/explain`,
  );
  return data;
}

/**
 * Send a security chatbot message with optional scan context and recent history.
 * @param {{ message: string, scanId?: string | null, history?: Array<{ role: 'user' | 'assistant', content: string }> }} payload
 */
export async function sendChatMessage(payload) {
  const { data } = await apiClient.post('/chat', payload);
  return data;
}
