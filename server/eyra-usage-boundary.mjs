import crypto from 'node:crypto';
import { FREE_MONTHLY_AI_ACTIONS } from '../src/lib/eyra-usage-policy.mjs';
import { billingActive, serverHeaders } from './eyra-auth-boundary.mjs';

const PLAN_LIMITS = { free: FREE_MONTHLY_AI_ACTIONS, pro: null, founder: null, institution: null };

/** Fail-closed monthly usage reservation; refunds only occur when no write was attempted. */
export function usageState(identity) {
  const month = new Date().toISOString().slice(0, 7);
  const billingEnabled = billingActive();
  const plan = billingEnabled && typeof identity.entitlement?.plan === 'string'
    && Object.hasOwn(PLAN_LIMITS, identity.entitlement.plan)
    ? identity.entitlement.plan
    : 'free';
  return {
    month,
    plan,
    used: 0,
    limit: PLAN_LIMITS[plan],
  };
}

export async function reserveUsage(identity, usage) {
  const policy = usageState(identity);
  if (usage?.month !== policy.month || usage.limit !== policy.limit || usage.plan !== policy.plan) {
    throw Object.assign(new Error('EYRA usage policy changed. Retry the request.'), { code: 'USAGE_CONTROLS_UNAVAILABLE' });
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
    throw Object.assign(new Error('EYRA usage reservation is unavailable.'), { code: 'USAGE_CONTROLS_UNAVAILABLE' });
  }
  if (!result.ok) throw Object.assign(new Error('EYRA usage reservation is unavailable.'), { code: 'USAGE_CONTROLS_UNAVAILABLE' });

  const payload = await result.json().catch(() => null);
  const reservation = Array.isArray(payload) && payload.length === 1 ? payload[0]
    : (!Array.isArray(payload) ? payload : null);
  const used = reservation?.used;
  if (typeof reservation?.allowed !== 'boolean' || typeof used !== 'number'
    || !Number.isSafeInteger(used) || used < 0
    || (reservation.allowed && (used === 0 || (policy.limit !== null && used > policy.limit)))) {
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

