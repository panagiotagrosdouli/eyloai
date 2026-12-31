import { FREE_ACCESS_FEATURES, FREE_ACCESS_MODE, PLAN_CATALOG } from '@/lib/plan-catalog';
import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight, Building2, Check, Crown, Loader2, Rocket, ShieldCheck, Sparkles, Zap,
} from 'lucide-react';
import { getBillingStatus, openBillingPortal, startCheckout } from '@/lib/billing';
import { checkoutReturnNotice } from '@/lib/billing-contract.mjs';
import { useAuth } from '@/lib/AuthContext';

const PLANS = PLAN_CATALOG.map(plan => ({ ...plan, icon: { free: Sparkles, pro: Zap, founder: Rocket, institution: Building2 }[plan.key] }));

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
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-6 text-center sm:p-8">
        <p className="eylo-eyebrow">Free early access</p>
        <h1 className="eylo-page-heading">Every active EYLO tool at €0</h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">No card, checkout or subscription is required. The current deployment keeps the complete active workspace open while external providers remain within their free usage limits.</p>
        {billing && <p className="mt-3 text-xs text-muted-foreground">Access: <span className="font-semibold uppercase text-primary">free</span> · checkout disabled</p>}
      </header>

      <div className="mx-auto mt-7 max-w-3xl rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm leading-6 text-emerald-800 dark:text-emerald-200">
        Free mode is active: research discovery, projects, learning, productivity, collaboration and EYRA are available without payment. AI usage remains bounded by the free provider allowance.
      </div>
      {notice && <div role="status" className="mx-auto mt-5 max-w-3xl rounded-xl border border-border bg-secondary/40 p-4 text-sm text-foreground">{notice}</div>}
      {error && <div role="alert" className="mx-auto mt-5 max-w-3xl rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-700 dark:text-red-300">{error}</div>}

      <div className="mt-5 text-center"><button type="button" disabled={!!workingPlan} onClick={() => setAttempt(value => value + 1)} className="min-h-11 rounded-xl border border-border px-4 text-sm font-medium disabled:opacity-40">Refresh billing status</button></div>
      {billing?.billing_configured && billing.checkout_blocked && <p role="status" className="mx-auto mt-4 max-w-3xl text-sm text-muted-foreground">An existing subscription is linked to your account. Manage it rather than starting another checkout.</p>}
      <section className="mt-10 grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
        <article className="rounded-2xl border border-primary/40 bg-card p-6 ring-1 ring-primary/20 sm:p-8">
          <div className="flex items-center justify-between gap-3"><h2 className="font-heading text-2xl font-bold">EYLO Free</h2><span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">€0 forever</span></div>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">The active product suite is open during early access. Nothing here starts a payment or requires a paid plan.</p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">{FREE_ACCESS_FEATURES.map(feature => <li key={feature} className="flex items-start gap-2 text-sm leading-6"><Check size={16} className="mt-1 shrink-0 text-emerald-500" />{feature}</li>)}</ul>
        </article>
        <article className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h2 className="font-heading text-lg font-bold">Provider status</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">The current deployment intentionally keeps payments off. Future plan descriptions are not purchasable and do not restrict the active workspace.</p>
          <div className="mt-5 rounded-xl border border-border bg-secondary/30 p-4 text-xs leading-5 text-muted-foreground"><span className="font-semibold text-foreground">Current mode:</span> {FREE_ACCESS_MODE ? 'free early access' : 'standard plan access'}</div>
        </article>
      </section>
      {!FREE_ACCESS_MODE && <section className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((plan, index) => {
          const Icon = plan.icon;
          const current = billing?.plan === plan.key;
          const isCheckout = ['pro', 'founder'].includes(plan.key);
          return (
            <motion.article
              key={plan.key}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className={`relative flex min-w-0 flex-col rounded-2xl border bg-card p-5 sm:p-6 ${plan.featured ? 'border-primary/50 ring-1 ring-primary/30' : 'border-border'}`}
            >
              {plan.featured && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full eyra-gradient px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white">Pro</span>}
              <div className={`grid h-10 w-10 place-items-center rounded-xl ${plan.featured ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}><Icon size={17} /></div>
              <h2 className="mt-4 font-heading text-lg font-bold">{plan.name}</h2>
              <div className="mt-2"><span className="break-words text-3xl font-bold tabular-nums">{plan.price}</span><span className="ml-2 text-[10px] text-muted-foreground">{plan.period}</span></div>
              <ul className="my-6 flex-1 space-y-2.5">{plan.features.map(feature => <li key={feature} className="flex items-start gap-2 text-xs leading-5 text-foreground/80"><Check size={13} className="mt-0.5 shrink-0 text-emerald-400" />{feature}</li>)}</ul>

              {current ? (
                <button disabled className="w-full rounded-xl border border-primary/30 bg-primary/5 py-2.5 text-xs font-semibold text-primary">Current plan</button>
              ) : isCheckout ? (
                <button
                  onClick={() => billingAction(plan.key)}
                  disabled={!billing?.billing_configured || billing.checkout_blocked || !!workingPlan}
                  className="inline-flex w-full items-center justify-center gap-2 min-h-11 rounded-xl eyra-gradient px-3 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {workingPlan === plan.key ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" /> : <Crown size={13} />}
                  {billing?.billing_configured ? billing.checkout_blocked ? 'Manage existing subscription' : `Test ${plan.name}` : 'Not available yet'}
                </button>
              ) : plan.key === 'institution' ? (
                <button disabled className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border py-2.5 text-xs font-semibold text-muted-foreground">Institution setup required <ArrowRight size={12} /></button>
              ) : (
                <button disabled className="w-full rounded-xl border border-border py-2.5 text-xs font-semibold text-muted-foreground">Included by default</button>
              )}
            </motion.article>
          );
        })}
      </section>}

      {billing?.can_manage_subscription && (
        <div className="mt-8 text-center">
          <button onClick={() => billingAction('portal')} disabled={!billing.billing_configured || !!workingPlan} className="rounded-xl border border-border px-5 py-2.5 text-xs font-semibold disabled:opacity-40">Manage subscription in Stripe</button>
        </div>
      )}

      <section className="mx-auto mt-14 max-w-3xl rounded-2xl border border-border bg-card p-6">
        <h2 className="font-heading text-lg font-bold">How subscription verification works</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            'Checkout Sessions are created server-side; secret keys never reach the browser.',
            'Stripe webhook signatures are verified before a plan changes.',
            'Cancellation or failed status returns the entitlement to Free.',
            'The UI reads the authenticated entitlement rather than trusting a query string.',
          ].map(item => <div key={item} className="flex items-start gap-2 rounded-xl bg-secondary/30 p-3 text-xs leading-5 text-muted-foreground"><ShieldCheck size={13} className="mt-0.5 shrink-0 text-primary" />{item}</div>)}
        </div>
      </section>
    </div>
  );
}
