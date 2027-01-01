import { getUsableSession } from './supabaseClient';
import { apiUrl } from './api-url.js';

/**
 * @param {string} query
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function discoverResearchPathway(query, { signal } = {}) {
  const session = await getUsableSession({ required: true, validate: true, signal });
  const response = await fetch(apiUrl('/api/research/discover'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.access_token },
    body: JSON.stringify({ query }),
    signal,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = Object.assign(new Error(body?.error || 'Research pathway request failed.'), {
      code: body?.code || 'RESEARCH_PIPELINE_FAILED',
      status: response.status,
    });
    throw error;
  }
  return body;
}
