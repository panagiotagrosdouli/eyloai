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
  // Nobody can buy a plan while billing is off, so the tools stay open.
  if (!status.billing_configured) return children;
  if (hasPlan(status.plan, minimum)) return children;

  return <AccessState
    icon={Crown}
    eyebrow={`${minimum} plan`}
    title={`This tool is included in ${minimum}.`}
    description={`Your current plan is ${status.plan}. Access is read from the authenticated billing entitlement stored on your account.`}
    actionHref="/pricing"
    actionLabel="View plans"
  />;
}
