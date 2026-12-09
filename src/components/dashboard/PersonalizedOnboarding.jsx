import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { USER_TYPE_OPTIONS } from '@/lib/persona';
import { useAuth } from '@/lib/AuthContext';
import { saveOnboardingGoal } from '@/services/onboarding-goals';

const AREAS = [
  ['research', 'Research'], ['study', 'Learning'], ['work', 'Career'], ['personal', 'Personal'],
];

function skippedKey(ownerId) { return `eylo:onboarding-skipped:${ownerId}`; }

export default function PersonalizedOnboarding() {
  const { user } = useAuth();
  const ownerId = user?.id || null;
  const generation = useRef(0);
  const ownerRef = useRef(ownerId);
  const busyRef = useRef(false);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [userType, setUserType] = useState('');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalArea, setGoalArea] = useState('research');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const request = ++generation.current;
    ownerRef.current = ownerId;
    busyRef.current = false;
    setVisible(false); setLoading(Boolean(ownerId)); setUserType(''); setGoalTitle(''); setBusy(false); setError(''); setNotice('');
    if (!ownerId) return undefined;
    let active = true;
    const cancelled = () => !active || request !== generation.current;
    try {
      if (window.localStorage.getItem(skippedKey(ownerId)) === '1') { setLoading(false); return () => { active = false; }; }
    } catch { /* The canonical profile marker remains the cross-device source of truth. */ }
    base44.auth.me().then(profile => {
      if (cancelled()) return;
      const completed = Boolean(profile?.onboarding_completed_at || profile?.user_type);
      setVisible(!completed);
      setUserType(profile?.user_type || '');
    }).catch(() => {
      if (!cancelled()) { setVisible(true); setError('Your profile could not be checked. Retry or skip onboarding.'); }
    }).finally(() => { if (!cancelled()) setLoading(false); });
    return () => { active = false; generation.current += 1; };
  }, [ownerId]);

  const skip = async () => {
    if (!ownerId || busyRef.current) return;
    const requestOwner = ownerId;
    const request = generation.current;
    busyRef.current = true; setBusy(true); setError('');
    try {
      await base44.auth.updateMe(
        { onboarding_completed_at: new Date().toISOString() },
        { expectedUserId: requestOwner, syncAuthMetadata: false },
      );
    } catch {
      try { window.localStorage.setItem(skippedKey(ownerId), '1'); } catch { /* The current session can still continue. */ }
    } finally {
      if (ownerId === ownerRef.current && request === generation.current) {
        setVisible(false); setBusy(false); busyRef.current = false;
      }
    }
  };

  const save = async event => {
    event.preventDefault();
    if (!ownerId || !userType || busyRef.current) return;
    const requestOwner = ownerId;
    const request = generation.current;
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const title = goalTitle.trim();
      if (title) await saveOnboardingGoal({ title, area: goalArea }, requestOwner);
      if (requestOwner !== ownerRef.current || request !== generation.current) return;
      const profile = await base44.auth.updateMe(
        { user_type: userType, onboarding_completed_at: new Date().toISOString() },
        { expectedUserId: requestOwner, syncAuthMetadata: false },
      );
      if (requestOwner !== ownerRef.current || request !== generation.current) return;
      if (profile?.user_type !== userType) throw new Error('Your role was not confirmed as saved. Retry.');
      setVisible(false);
      if (title) setNotice('Your profile and first goal are saved in your workspace.');
    } catch (saveError) {
      if (requestOwner === ownerRef.current && request === generation.current) setError(saveError?.message || 'We could not save onboarding. Your answers are still here; retry or skip.');
    } finally {
      if (requestOwner === ownerRef.current && request === generation.current) {
        busyRef.current = false; setBusy(false);
      }
    }
  };

  if (loading || !visible) return notice ? <p role="status" className="eylo-page mx-auto max-w-7xl text-sm text-muted-foreground">{notice}</p> : null;

  return <section className="eylo-page mx-auto max-w-7xl" aria-labelledby="personalized-onboarding-title">
    <form onSubmit={save} className="rounded-2xl border border-primary/20 bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="eylo-eyebrow">A workspace shaped around you</p>
          <h1 id="personalized-onboarding-title" className="mt-1 text-xl font-semibold text-foreground">What would you like to move forward?</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Choose a role to personalize EYLO. Add one goal if you want; it will be saved to your private Life Goals and can be edited later.</p>
        </div>
        <button type="button" onClick={skip} disabled={busy} className="min-h-10 rounded-lg border border-border px-3 text-sm font-medium disabled:opacity-50">Skip for now</button>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <label className="block text-sm font-medium">I use EYLO as
          <select required value={userType} onChange={event => setUserType(event.target.value)} disabled={busy} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal">
            <option value="">Choose a role</option>
            {USER_TYPE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium md:col-span-2">First goal <span className="font-normal text-muted-foreground">(optional)</span>
          <input value={goalTitle} maxLength={160} onChange={event => setGoalTitle(event.target.value)} disabled={busy} placeholder="For example, finish my literature review" className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal" />
        </label>
      </div>
      {goalTitle.trim() && <label className="mt-4 block max-w-sm text-sm font-medium">Goal area
        <select value={goalArea} onChange={event => setGoalArea(event.target.value)} disabled={busy} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal">
          {AREAS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="mt-4 text-sm text-muted-foreground">{notice}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!userType || busy} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {busy ? <><Loader2 size={16} className="animate-spin" aria-hidden="true"/>Saving…</> : <><Sparkles size={16} aria-hidden="true"/>Save and continue<ArrowRight size={15} aria-hidden="true"/></>}
        </button>
        <span className="text-xs text-muted-foreground">No recommendations or persistent memory are enabled by this choice.</span>
      </div>
    </form>
  </section>;
}
