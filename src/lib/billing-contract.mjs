export const PLAN_RANK = Object.freeze({ free: 0, pro: 1, founder: 2, institution: 3 });

export function hasPlan(current, minimum) {
  return typeof current === 'string' && typeof minimum === 'string'
    && Object.hasOwn(PLAN_RANK, current) && Object.hasOwn(PLAN_RANK, minimum)
    && PLAN_RANK[current] >= PLAN_RANK[minimum];
}

export function readBillingCapability(value) {
  if (typeof value?.billing !== 'boolean') throw new Error('Billing availability could not be verified.');
  return value.billing;
}

export function requireBillingStatus(value) {
  if (!value || typeof value.plan !== 'string' || !Object.hasOwn(PLAN_RANK, value.plan)
    || typeof value.billing_configured !== 'boolean' || typeof value.subscription_status !== 'string'
    || !value.subscription_status.trim() || typeof value.can_manage_subscription !== 'boolean'
    || typeof value.checkout_blocked !== 'boolean') {
    throw new Error('Billing status could not be verified. Refresh before continuing.');
  }
  return value;
}

/** Only Stripe's default hosted Checkout and customer portal origins are allowed. */
export function requireStripeRedirect(value, action) {
  const prefix = action === 'checkout' ? 'https://checkout.stripe.com/' : action === 'portal' ? 'https://billing.stripe.com/' : null;
  if (!prefix || typeof value !== 'string' || !value.startsWith(prefix)
    || value.length <= prefix.length || /[\s\\\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error('The Stripe destination could not be verified.');
  }
  return value;
}

export function subscriptionControls(entitlement) {
  return {
    can_manage_subscription: typeof entitlement?.stripe_customer_id === 'string' && /^cus_[A-Za-z0-9]+$/.test(entitlement.stripe_customer_id),
    checkout_blocked: Boolean(entitlement?.stripe_subscription_id
      && ['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused'].includes(entitlement.subscription_status)),
  };
}

export function checkoutReturnNotice(result, billing) {
  if (result === 'cancelled') return 'Checkout was cancelled. Review your current access below.';
  if (result !== 'success') return '';
  if (billing?.billing_configured === true && ['pro','founder'].includes(billing.plan)
    && ['active','trialing'].includes(billing.subscription_status)) {
    return 'Your account currently has confirmed paid-plan access in this test environment. This does not verify a specific Checkout Session.';
  }
  return 'Returned from Checkout. This link is not proof of payment or access. Refresh your billing status to check the server-confirmed plan.';
}
