import { PLAN_CATALOG } from '@/lib/plan-catalog';
import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen, Check, Crown, GraduationCap, Loader2, Zap,
} from 'lucide-react';
import { getBillingStatus, openBillingPortal, startCheckout } from '@/lib/billing';
import { checkoutReturnNotice } from '@/lib/billing-contract.mjs';
import { useAuth } from '@/lib/AuthContext';

const PLANS = PLAN_CATALOG.map(plan => ({ ...plan, icon: { free: BookOpen, student: GraduationCap, pro: Zap }[plan.key] }));

export default function Pricing() {
  const { user } = useAuth();
  return user?.id ? <OwnedPricing key={user.id} ownerId={user.id} /> : null;
}

function OwnedPricing({ ownerId }) {
  const [billing, setBilling] = useState(null);
  const [loading, setLoading] = useState(true);
  const [workingPlan, setWorkingPlan] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const pendingAction = useRef(false);
  const checkoutResult = new URLSearchParams(window.location.search).get('checkout');
  const notice = checkoutReturnNotice(checkoutResult, billing);

  useEffect(() => {
    let active = true;
    setLoading(true); setBilling(null); setError('');
    getBillingStatus(ownerId).then(status => { if (active) setBilling(status); })
      .catch(() => { if (active) setError('Billing status could not be verified. Refresh before choosing a plan.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [ownerId, attempt]);

  const billingAction = async (plan) => {
    if (pendingAction.current || !billing?.billing_configured) return;
    if (plan === 'portal' ? !billing.can_manage_subscription : billing.checkout_blocked) return;
    pendingAction.current = true;
    setWorkingPlan(plan); setError('');
    try {
      if (plan === 'portal') await openBillingPortal(ownerId);
      else await startCheckout(plan, ownerId);
    } catch (actionError) {
      setError(actionError?.code === 'EXISTING_SUBSCRIPTION'
        ? 'An existing subscription was found. Refresh billing and use Manage subscription.'
        : 'The billing action could not be confirmed. Refresh before retrying.');
      pendingAction.current = false;
      setWorkingPlan('');
    }
  };

  if (loading) return <div role="status" className="grid min-h-[50vh] place-items-center"><Loader2 className="animate-spin motion-reduce:animate-none text-primary" /><span className="sr-only">Checking billing status</span></div>;

  return (
    <div className="w-full px-4 py-8 sm:px-8">
      <header className="rounded-2xl border border-border bg-card p-6 sm:p-8">
        <p className="eylo-eyebrow">Plans & access</p>
        <h1 className="eylo-page-heading">Choose the right EYLO plan</h1>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Pick the level that fits your research.</p>
        {billing && <p className="mt-3 text-xs text-muted-foreground">Current access: <span className="font-semibold uppercase text-primary">{billing.plan}</span> · {billing.billing_configured ? billing.billing_mode === 'live' ? 'payments open' : 'test payments' : 'early access'}</p>}
      </header>

      <div className="mt-7 rounded-xl border border-border bg-card p-4 text-sm leading-6 text-muted-foreground">
        {billing?.billing_configured
          ? billing.billing_mode === 'live' ? 'Payment happens on Stripe’s secure page. You can change or cancel your plan there at any time.' : 'Test mode: no real card is charged.'
          : 'Paid plans are not open yet. During early access you can use EYLO without paying.'}
      </div>
      {notice && <div role="status" className="mt-5 rounded-xl border border-border bg-secondary/40 p-4 text-sm text-foreground">{notice}</div>}
      {error && <div role="alert" className="mt-5 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-700 dark:text-red-300">{error}</div>}

      {(billing?.billing_configured || error) && <div className="mt-5"><button type="button" disabled={!!workingPlan} onClick={() => setAttempt(value => value + 1)} className="min-h-11 rounded-xl border border-border px-4 text-sm font-medium disabled:opacity-40">Refresh billing status</button></div>}
      {billing?.billing_configured && billing.checkout_blocked && <p role="status" className="mt-4 text-sm text-muted-foreground">An existing subscription is linked to your account. Manage it rather than starting another checkout.</p>}
      <section className="mt-8 grid gap-5 lg:grid-cols-3">
        {PLANS.map((plan, index) => {
          const Icon = plan.icon;
          const current = billing?.plan === plan.key;
          const isCheckout = plan.checkout === true;
          return (
            <motion.article
              key={plan.key}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className={`relative flex min-w-0 flex-col rounded-2xl border bg-card p-5 sm:p-6 ${plan.featured ? 'border-primary/50 ring-1 ring-primary/30' : 'border-border'}`}
            >
              <div className={`grid h-10 w-10 place-items-center rounded-xl ${plan.featured ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}><Icon size={17} /></div>
              <h2 className="mt-4 font-heading text-lg font-bold">{plan.name}</h2>
              <div className="mt-2"><span className="break-words text-3xl font-bold tabular-nums">{plan.price}</span><span className="ml-2 text-[10px] text-muted-foreground">{plan.period}</span></div>
              <ul className="my-6 flex-1 space-y-2.5">{plan.features.map(feature => <li key={feature} className="flex items-start gap-2 text-xs leading-5 text-foreground/80"><Check size={13} className="mt-0.5 shrink-0 text-primary" />{feature}</li>)}</ul>

              {current ? (
                <button disabled className="min-h-11 w-full rounded-xl border border-primary/30 bg-primary/5 py-2.5 text-xs font-semibold text-primary">Current plan</button>
              ) : isCheckout ? (
                <button
                  onClick={() => billingAction(plan.key)}
                  disabled={!billing?.billing_configured || billing.checkout_blocked || !!workingPlan}
                  className="inline-flex w-full items-center justify-center gap-2 min-h-11 rounded-xl eyra-gradient px-3 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {workingPlan === plan.key ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" /> : <Crown size={13} />}
                  {billing?.billing_configured ? billing.checkout_blocked ? 'Manage existing subscription' : `${billing.billing_mode === 'live' ? 'Choose' : 'Test'} ${plan.name}` : 'Not available yet'}
                </button>
              ) : (
                <button disabled className="min-h-11 w-full rounded-xl border border-border py-2.5 text-xs font-semibold text-muted-foreground">{plan.key === 'free' ? 'Included in your plan' : 'Not available yet'}</button>
              )}
            </motion.article>
          );
        })}
      </section>

      {billing?.can_manage_subscription && (
        <div className="mt-8">
          <button onClick={() => billingAction('portal')} disabled={!billing.billing_configured || !!workingPlan} className="rounded-xl border border-border px-5 py-2.5 text-xs font-semibold disabled:opacity-40">Manage subscription in Stripe</button>
        </div>
      )}
    </div>
  );
}
