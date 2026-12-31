import React, { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import { getBillingStatus, hasPlan } from '@/lib/billing';
import { useAuth } from '@/lib/AuthContext';
import AccessState from '@/components/system/AccessState';

export default function PlanGate({ minimum = 'pro', children }) {
  const { user } = useAuth();
  return user?.id ? <OwnedPlanGate key={user.id} ownerId={user.id} minimum={minimum}>{children}</OwnedPlanGate> : null;
}

function OwnedPlanGate({ ownerId, minimum, children }) {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getBillingStatus(ownerId).then(value => { if (active) setStatus(value); })
      .catch(() => { if (active) setError('Could not verify plan access.'); });
    return () => { active = false; };
  }, [ownerId]);

  if (!status && !error) return <AccessState loading loadingLabel="Checking your plan access…" />;
  if (error) return <AccessState eyebrow="Access check" title="Plan access could not be verified." description={error} />;
  if (!status.billing_configured) {
    return (
      <>
        <div className="mx-auto mt-4 max-w-6xl rounded-xl border border-border bg-card/60 px-4 py-2 text-center text-[10px] text-muted-foreground">
          Paid-plan verification is pending on this deployment; access remains subject to the configured entitlement.
        </div>
        {children}
      </>
    );
  }
  if (hasPlan(status.plan, minimum)) return children;

  return <AccessState
    icon={Crown}
    eyebrow={`${minimum} plan`}
    title={`This tool is included in ${minimum}.`}
    description={`Your current plan is ${status.plan}. Access is read from the authenticated billing entitlement stored on your account.`}
    actionHref="/pricing"
    actionLabel="View plans"
    note={!status.billing_configured ? 'Checkout is not configured on this deployment yet. The pricing page lists the configuration still required.' : undefined}
  />;
}
