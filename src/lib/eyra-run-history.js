// Authenticated EYRA run history client. This is intentionally opt-in:
// hosted agent ledger migration and EYRA_DURABLE_RUNS_ENABLED must be active.
import { protectedApiFetch } from '@/lib/protected-api';
import { hasUniqueLedgerIdentities } from './eyra-run-review.mjs';
import { readProtectedJson, assertProtectedResponseActive, SessionChangedError } from '@/lib/auth/sessionRequest.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class EyraRunHistoryError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'EyraRunHistoryError';
    this.status = status;
    this.code = code;
  }
}

/** @param {string} method @param {{ owner: string, signal?: AbortSignal, id?: string, action?: string }} options */
async function authenticatedRunRequest(method, { owner, signal, id, action }) {
  if (!owner) throw new SessionChangedError();
  if (id !== undefined && (typeof id !== 'string' || !UUID.test(id))) {
    throw new EyraRunHistoryError('Invalid EYRA run identifier.', 400, 'INVALID_RUN_ID');
  }
  const url = new URL('/api/eyra-runs', window.location.origin);
  if (method === 'GET') {
    if (id) url.searchParams.set('id', id);
    else url.searchParams.set('limit', '20');
  }
  const timeout = AbortSignal.timeout(15_000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await protectedApiFetch(url.pathname + url.search, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(method === 'GET' ? {} : { body: JSON.stringify({ id, ...(action ? { action } : {}) }) }),
    cache: 'no-store',
    signal: requestSignal,
  }, owner);
  const data = await readProtectedJson(response);
  assertProtectedResponseActive(response);
  requestSignal.throwIfAborted();
  if (!response.ok) {
    const unavailable = response.status === 503;
    throw new EyraRunHistoryError(
      unavailable
        ? 'Run history is not activated in this environment.'
        : typeof data?.error === 'string' ? data.error : 'EYRA run history request failed.',
      response.status,
      typeof data?.code === 'string' ? data.code : 'RUN_HISTORY_ERROR',
    );
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new EyraRunHistoryError('Invalid run history response.', 502, 'INVALID_RUN_HISTORY_RESPONSE');
  }
  return data;
}

export async function listEyraAgentRuns(owner, signal) {
  const result = await authenticatedRunRequest('GET', { owner, signal });
  if (!hasUniqueLedgerIdentities(result.runs, 20)) {
    throw new EyraRunHistoryError('Invalid run history records.', 502, 'INVALID_RUN_HISTORY_RESPONSE');
  }
  return result.runs;
}

export async function loadEyraAgentRun(id, owner, signal) {
  const result = await authenticatedRunRequest('GET', { id, owner, signal });
  if (!hasUniqueLedgerIdentities([result.run], 1) || result.run.id !== id
    || !hasUniqueLedgerIdentities(result.actions, 8)) {
    throw new EyraRunHistoryError('Invalid run details.', 502, 'INVALID_RUN_HISTORY_RESPONSE');
  }
  return result;
}

export async function cancelEyraAgentRun(id, owner, signal) {
  const result = await authenticatedRunRequest('POST', { id, owner, signal, action: 'cancel' });
  if (result.run_id !== id || result.status !== 'cancelled') {
    throw new EyraRunHistoryError('Cancellation was not confirmed.', 502, 'CANCELLATION_NOT_CONFIRMED');
  }
  return result;
}

export async function reviewStaleEyraAgentRun(id, owner, signal) {
  const result = await authenticatedRunRequest('POST', { id, owner, signal, action: 'review_stale' });
  if (result.run_id !== id || result.status !== 'needs_review'
    || result.recovery !== 'manual_inspection_only') {
    throw new EyraRunHistoryError('Stale run review was not confirmed.', 502, 'REVIEW_NOT_CONFIRMED');
  }
  return result;
}

export async function deleteEyraAgentRun(id, owner, signal) {
  const result = await authenticatedRunRequest('DELETE', { id, owner, signal });
  if (result.run_id !== id || result.deleted !== true) {
    throw new EyraRunHistoryError('Deletion was not confirmed.', 502, 'DELETION_NOT_CONFIRMED');
  }
  return result;
}
