import React from 'react';
import { Settings2 } from 'lucide-react';
import { useCapabilities } from '@/lib/capabilities';
import AccessState from '@/components/system/AccessState';

const COPY = {
  institution_analytics: {
    eyebrow: 'Deployment capability',
    title: 'Institution analytics needs administrator setup.',
    description: 'The analytics dashboard is implemented, but its database schema, permissions and account isolation must be verified before it can be enabled on this deployment.',
    action: 'Return to workspace',
    href: '/home',
  },
};

export default function CapabilityGate({ capability, children }) {
  const { data, loading, error, refresh } = useCapabilities();
  const content = COPY[capability] || {
    eyebrow: 'Service status',
    title: 'This service is not active on this deployment.',
    description: 'The rest of your EYLO workspace remains available.',
    action: 'Return to workspace',
    href: '/home',
  };

  if (loading) return <AccessState loading loadingLabel="Checking service availability…" />;

  if (data[capability]) return children;

  return <AccessState
    icon={Settings2}
    eyebrow={content.eyebrow}
    title={content.title}
    description={error || content.description}
    actionLabel={content.action}
    actionHref={content.href}
    onRetry={refresh}
  />;
}
