import { getUsableSession } from './supabaseClient';

export async function discoverResearchPathway(query, { signal } = {}) {
  const session = await getUsableSession({ required: true, validate: true, signal });
  const response = await fetch('/api/research/discover', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.access_token },
    body: JSON.stringify({ query }),
    signal,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body?.error || 'Research pathway request failed.');
    error.code = body?.code || 'RESEARCH_PIPELINE_FAILED';
    error.status = response.status;
    throw error;
  }
  return body;
}
