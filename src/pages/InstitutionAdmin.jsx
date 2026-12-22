import React, { useEffect, useState } from 'react';
import { Activity, BarChart3, Loader2, ShieldCheck, Users } from 'lucide-react';
import { protectedApiFetch } from '@/lib/protected-api';
import { useAuth } from '@/lib/AuthContext';
import { readProtectedJson } from '@/lib/auth/sessionRequest.mjs';
import { ANALYTICS_COUNT_LABELS, projectWorkspaceAnalytics, describeAnalyticsScope } from '@/lib/analytics-readiness.mjs';

export default function InstitutionAdmin() {
  const { user } = useAuth();
  return user?.id ? <OwnedAnalytics key={user.id} ownerId={user.id} /> : null;
}

function OwnedAnalytics({ ownerId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
    setData(null); setError(''); setLoading(true);
    const load = async () => {
      const response = await protectedApiFetch('/api/admin-analytics', { signal, cache: 'no-store', redirect: 'error' }, ownerId);
      const result = await readProtectedJson(response);
      signal.throwIfAborted();
      if (!response.ok) throw Object.assign(new Error('Analytics unavailable.'), { code: result?.code });
      if (!controller.signal.aborted) setData(projectWorkspaceAnalytics(result));
    };
    load().catch(loadError => {
      if (!controller.signal.aborted) setError(['ANALYTICS_NOT_ENABLED','ANALYTICS_NOT_CONFIGURED'].includes(loadError?.code)
        ? 'Analytics is awaiting verified database setup. No totals are available yet.'
        : 'Workspace analytics could not be verified. Refresh to try again.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [ownerId, attempt]);

  return <div className="eylo-page mx-auto max-w-6xl">
    <header className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:p-8">
      <div className="min-w-0"><p className="eylo-eyebrow">Workspace administration</p><h1 className="eylo-page-heading mt-2">Workspace Analytics</h1></div>
      <button type="button" disabled={loading} onClick={() => { setData(null); setLoading(true); setAttempt(value => value + 1); }} className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 disabled:opacity-50">Refresh analytics</button>
    </header>
    {loading ? <div role="status" className="grid min-h-[30vh] place-items-center"><Loader2 className="animate-spin motion-reduce:animate-none text-primary" /><span className="sr-only">Checking analytics</span></div>
      : error ? <div role="alert" className="rounded-2xl border border-border bg-card p-6 text-sm leading-6 text-muted-foreground">{error}</div>
      : data && <>
        <div className="mb-5 rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-3"><ShieldCheck size={19} className="shrink-0 text-primary" aria-hidden="true" /><div className="min-w-0"><h2 className="break-words font-heading font-bold">{data.institution_name}</h2><p className="text-xs text-muted-foreground">{data.scope === 'institution' ? 'Active-member aggregates' : 'Private workspace totals'} · updated {new Date(data.generated_at).toLocaleString()}</p></div></div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{describeAnalyticsScope(data.scope)}</p>
          <p className="mt-2 text-xs text-muted-foreground">Counts are records, not unique publications or research impact. AI usage refers to the current UTC month.</p>
        </div>
        <section aria-label="Workspace metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0 rounded-2xl border border-border bg-card p-5"><Users size={16} className="text-primary" aria-hidden="true" /><p className="mt-3 break-words text-3xl font-semibold tabular-nums">{data.members}</p><p className="text-xs text-muted-foreground">{data.scope === 'institution' ? 'Active members' : 'Workspace owner'}</p></div>
          <div className="min-w-0 rounded-2xl border border-border bg-card p-5"><Activity size={16} className="text-primary" aria-hidden="true" /><p className="mt-3 break-words text-3xl font-semibold tabular-nums">{data.ai_actions_this_month}</p><p className="text-xs text-muted-foreground">Recorded AI actions this month</p></div>
          {Object.entries(data.counts).map(([key, value]) => <div key={key} className="min-w-0 rounded-2xl border border-border bg-card p-5"><BarChart3 size={16} className="text-primary" aria-hidden="true" /><p className="mt-3 break-words text-3xl font-semibold tabular-nums">{value}</p><p className="text-xs text-muted-foreground">{ANALYTICS_COUNT_LABELS[key]}</p></div>)}
        </section>
      </>}
  </div>;
}
