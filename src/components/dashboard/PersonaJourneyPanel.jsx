import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Circle, Loader2, Route } from 'lucide-react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { getPersonaJourney } from '@/lib/persona-journeys.mjs';
import { useAuth } from '@/lib/AuthContext';

export default function PersonaJourneyPanel() {
  const { user } = useAuth();
  const [userType, setUserType] = useState('');
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(Boolean(user?.id));

  useEffect(() => {
    let active = true;
    if (!user?.id) { setLoading(false); return () => { active = false; }; }
    setLoading(true);
    base44.auth.me().then(profile => {
      if (active && profile?.id === user.id) setUserType(profile.user_type || 'phd');
    }).catch(() => {
      if (active) setUserType('phd');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.id]);

  if (loading) return <section className="eylo-page mx-auto max-w-7xl" aria-label="Loading your path"><div className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground"><Loader2 className="mr-2 inline animate-spin" size={15} aria-hidden="true" />Preparing your path…</div></section>;
  if (!userType) return null;

  const journey = getPersonaJourney(userType);
  const activeStage = journey.stages[selected] || journey.stages[0];

  return (
    <section className="eylo-page mx-auto max-w-7xl" aria-labelledby="persona-journey-title">
      <div className="rounded-2xl border border-primary/20 bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="eylo-eyebrow inline-flex items-center gap-2"><Route size={14} aria-hidden="true" /> Your path</p>
            <h2 id="persona-journey-title" className="mt-1 text-xl font-semibold text-foreground">{journey.label}: a clear route through EYLO</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{journey.audience}</p>
          </div>
          <Link to="/profile" className="inline-flex min-h-10 items-center rounded-lg border border-border px-3 text-xs font-semibold text-muted-foreground hover:border-primary/40 hover:text-primary">Change role</Link>
        </div>
        <ol className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5" aria-label={`${journey.label} stages`}>
          {journey.stages.map((stage, index) => {
            const active = index === selected;
            return <li key={stage.label}>
              <button type="button" onClick={() => setSelected(index)} aria-current={active ? 'step' : undefined} className={`group flex min-h-24 w-full flex-col items-start rounded-xl border p-3 text-left transition ${active ? 'border-primary/45 bg-primary/[0.07]' : 'border-border bg-background hover:border-primary/30'}`}>
                <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.14em] text-primary">{active ? <CheckCircle2 size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />} Step {index + 1}</span>
                <span className="mt-2 text-sm font-semibold text-foreground">{stage.label}</span>
              </button>
            </li>;
          })}
        </ol>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-background p-4">
          <div className="min-w-0"><p className="text-sm font-semibold text-foreground">Step {selected + 1}: {activeStage.label}</p><p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{activeStage.detail}</p></div>
          <Link to={activeStage.href} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">{activeStage.action}<ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  );
}
