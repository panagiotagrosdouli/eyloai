import crypto from 'node:crypto';
import { MONTHLY_AI_ACTIONS, freePoolActions } from '../src/lib/eyra-usage-policy.mjs';
import { billingActive, serverHeaders } from './eyra-auth-boundary.mjs';

const unavailable = () => Object.assign(new Error('EYRA usage reservation is unavailable.'), { code: 'USAGE_CONTROLS_UNAVAILABLE' });

// The shared pool matters once AI is paid for: when plans are on sale, or when
// the owner sets the pool explicitly.
const freePoolActive = () => billingActive() || Boolean(process.env.EYRA_FREE_POOL_ACTIONS?.trim());

/**
 * Counts every account's actions this month. Concurrent requests can overshoot
 * the pool by the few that were already in flight; the per-account limit in
 * reserve_eyra_usage stays exact.
 */
async function freePoolExhausted(identity, usage) {
  let result;
  try {
    result = await fetch(
      `${identity.supabaseUrl}/rest/v1/eyra_usage_actions?usage_month=eq.${encodeURIComponent(usage.month)}&select=action_id`,
      {
        method: 'HEAD',
        headers: { ...serverHeaders(identity.serverKey), prefer: 'count=exact', range: '0-0' },
        cache: 'no-store',
        signal: AbortSignal.timeout(15_000),
      },
    );
  } catch {
    throw unavailable();
  }
  const total = /\/(\d+)$/.exec(result.headers.get('content-range') || '')?.[1];
  // PostgREST answers 416 for a range on an empty table but still reports the total.
  if ((!result.ok && result.status !== 416) || total === undefined) throw unavailable();
  return Number(total) >= freePoolActions(process.env);
}

/** Fail-closed monthly usage reservation; refunds only occur when no write was attempted. */
export function usageState(identity) {
  const month = new Date().toISOString().slice(0, 7);
  const billingEnabled = billingActive();
  const plan = billingEnabled && typeof identity.entitlement?.plan === 'string'
    && Object.hasOwn(MONTHLY_AI_ACTIONS, identity.entitlement.plan)
    ? identity.entitlement.plan
    : 'free';
  return {
    month,
    plan,
    used: 0,
    limit: MONTHLY_AI_ACTIONS[plan],
  };
}

export async function reserveUsage(identity, usage) {
  if (usage.plan === 'free' && freePoolActive() && await freePoolExhausted(identity, usage)) {
    return { allowed: false, poolExhausted: true, used: usage.used, actionId: null,
      serverKey: identity.serverKey, supabaseUrl: identity.supabaseUrl };
  }
  const actionId = crypto.randomUUID();
  let result;
  try {
    result = await fetch(
      `${identity.supabaseUrl}/rest/v1/rpc/reserve_eyra_usage`,
      {
        method: 'POST',
        headers: serverHeaders(identity.serverKey),
        body: JSON.stringify({
          p_action_id: actionId,
          p_user_id: identity.user.id,
          p_usage_month: usage.month,
          p_limit: usage.limit,
        }),
        signal: AbortSignal.timeout(15_000),
      },
    );
  } catch {
    throw unavailable();
  }
  if (!result.ok) throw unavailable();

  const payload = await result.json().catch(() => null);
  const reservation = Array.isArray(payload) && payload.length === 1 ? payload[0]
    : (!Array.isArray(payload) ? payload : null);
  const used = reservation?.used;
  if (typeof reservation?.allowed !== 'boolean' || typeof used !== 'number'
    || !Number.isSafeInteger(used) || used < 0
    || (reservation.allowed && (used === 0 || used > usage.limit))) {
    throw Object.assign(new Error('EYRA usage reservation returned invalid data.'), { code: 'USAGE_CONTROLS_UNAVAILABLE' });
  }
  return {
    allowed: reservation.allowed,
    used,
    actionId: reservation?.allowed === true ? actionId : null,
    serverKey: identity.serverKey,
    supabaseUrl: identity.supabaseUrl,
  };
}

export async function releaseUsage(reservation) {
  if (!reservation?.actionId) return;

  try {
    const rollback = await fetch(
      `${reservation.supabaseUrl}/rest/v1/rpc/release_eyra_usage`,
      {
        method: 'POST',
        headers: serverHeaders(reservation.serverKey),
        body: JSON.stringify({ p_action_id: reservation.actionId }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    // HTTP failures do not throw in fetch. Report unsuccessful quota refunds
    // so operators can investigate unexpected usage counts.
    if (!rollback.ok) {
      console.error('EYRA usage rollback was rejected', {
        status: rollback.status,
        actionId: reservation.actionId,
      });
    }
  } catch {
    console.error('EYRA usage rollback failed', { actionId: reservation.actionId });
  }
}

