// One source for AI allowances: the server enforces these numbers and the plan
// pages display them. Every plan must be finite, because EYLO pays the AI
// provider per use; an unlimited plan could cost more than it earns.
export const FREE_MONTHLY_AI_ACTIONS = 50;

export const MONTHLY_AI_ACTIONS = Object.freeze({
  free: FREE_MONTHLY_AI_ACTIONS,
  student: 150,
  pro: 400,
  // No longer sold. Kept so an existing entitlement still resolves to a limit.
  founder: 400,
  institution: 400,
});

// Once this many actions have run in a month across all accounts, free accounts
// wait for the next month. Paying accounts keep their own allowance.
export const DEFAULT_FREE_POOL_ACTIONS = 2000;

export function freePoolActions(env = {}) {
  const raw = String(env.EYRA_FREE_POOL_ACTIONS ?? '').trim();
  return /^\d{1,7}$/.test(raw) ? Number(raw) : DEFAULT_FREE_POOL_ACTIONS;
}

/** What the user reads when a reservation is refused. */
export function usageLimitMessage({ plan, limit, poolExhausted = false, billing = false }) {
  if (poolExhausted) {
    return `Free EYRA answers have run out for everyone this month. They start again on the 1st.${billing ? ' Paid plans still work.' : ''}`;
  }
  if (!billing) return `You have used your ${limit} EYRA answers for this month. They start again on the 1st.`;
  return plan === 'free'
    ? `The free plan includes ${limit} EYRA AI actions per month. Upgrade to continue.`
    : `Your plan includes ${limit} EYRA AI actions per month. They start again on the 1st.`;
}
