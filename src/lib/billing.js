import { apiUrl } from '@/lib/api-url';
import { FREE_MONTHLY_AI_ACTIONS } from '@/lib/eyra-usage-policy.mjs';
import { protectedApiFetch } from '@/lib/protected-api';

import { readProtectedJson } from '@/lib/auth/sessionRequest.mjs';
import { readBillingCapability, requireBillingStatus, requireStripeRedirect } from '@/lib/billing-contract.mjs';
export { PLAN_RANK, hasPlan } from '@/lib/billing-contract.mjs';

const EARLY_ACCESS_STATUS = Object.freeze({
  plan: 'free',
  subscription_status: 'early_access',
  renewal_at: '',
  billing_configured: false,
  can_manage_subscription: false,
  checkout_blocked: false,
  limits: {
    ai_actions: FREE_MONTHLY_AI_ACTIONS,
    projects: null,
    scheduled_monitoring: false,
  },
});

async function billingRequest(options = {}, expectedUserId) {
  return protectedApiFetch('/api/billing', options, expectedUserId);
}

async function billingIsConfigured() {
  const response = await fetch(apiUrl('/api/capabilities'), {
    headers: { accept: 'application/json' },
    cache: 'no-store', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Could not verify deployment capabilities.');
  const capabilities = await response.json();
  return readBillingCapability(capabilities);
}

export async function getBillingStatus(expectedUserId = undefined) {
  // Billing-disabled deployments are explicitly open for early access. Check
  // this public capability before touching authentication so premium tools do
  // not get blocked by an irrelevant subscription request.
  try {
    const configured = await billingIsConfigured();
    if (!configured) return { ...EARLY_ACCESS_STATUS };
  } catch {
    // If capability detection is unavailable, fail closed through the
    // authenticated billing endpoint instead of guessing an entitlement.
  }

  const response = await billingRequest({}, expectedUserId);
  const result = await readProtectedJson(response);
  if (!response.ok) throw new Error('Could not load billing status.');
  return requireBillingStatus(result);
}

export async function startCheckout(plan, expectedUserId = undefined) {
  const response = await billingRequest({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'checkout', plan }),
  }, expectedUserId);
  const result = await readProtectedJson(response);
  if (!response.ok) {
    throw Object.assign(
      new Error(result.error || 'Checkout could not start.'),
      { code: result.code },
    );
  }
  window.location.assign(requireStripeRedirect(result.url, 'checkout'));
}

export async function openBillingPortal(expectedUserId = undefined) {
  const response = await billingRequest({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'portal' }),
  }, expectedUserId);
  const result = await readProtectedJson(response);
  if (!response.ok) throw new Error(result.error || 'Billing portal could not open.');
  window.location.assign(requireStripeRedirect(result.url, 'portal'));
}
