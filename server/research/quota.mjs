// @ts-nocheck
import { usageLimitMessage } from '../../src/lib/eyra-usage-policy.mjs';
import { authenticate, billingActive } from '../eyra-auth-boundary.mjs';
import { usageState, reserveUsage, releaseUsage } from '../eyra-usage-boundary.mjs';
import { resolveEyraAiProvider } from '../eyra-ai-provider.mjs';

const unavailable = () => Object.assign(new Error('EYRA usage controls are unavailable. No research request was run.'),
  { code: 'USAGE_CONTROLS_UNAVAILABLE', status: 503 });

/**
 * A pathway makes several metered model calls, so it costs one EYRA action
 * under the same monthly limit as /api/eyra. Returns a refund function.
 * Source-only runs (no metered provider) cost nothing.
 */
export async function reserveResearchAction(authorization, { requestHeaders } = {}) {
  const provider = resolveEyraAiProvider(process.env, { requestHeaders });
  if (!provider.publicOrMetered || !provider.apiKey) return async () => {};

  let usage, reservation;
  try {
    const identity = await authenticate(authorization);
    if (!identity?.serverKey) throw unavailable();
    usage = usageState(identity);
    reservation = await reserveUsage(identity, usage);
  } catch {
    throw unavailable();
  }
  if (!reservation.allowed) {
    throw Object.assign(new Error(usageLimitMessage({ ...usage, poolExhausted: reservation.poolExhausted, billing: billingActive() })),
      { code: 'PLAN_LIMIT_REACHED', status: 429 });
  }
  return () => releaseUsage(reservation);
}
