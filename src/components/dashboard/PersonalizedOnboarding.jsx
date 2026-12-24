import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { USER_TYPE_OPTIONS } from '@/lib/persona';
import { useAuth } from '@/lib/AuthContext';
import { saveOnboardingGoal } from '@/services/onboarding-goals';
import { completeOnboarding, onboardingFailureMessage } from '@/lib/onboarding-completion.mjs';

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
  const [interests, setInterests] = useState('');
  const [goalArea, setGoalArea] = useState('research');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [goalConfirmed, setGoalConfirmed] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  useEffect(() => {
    const request = ++generation.current;
    ownerRef.current = ownerId;
    busyRef.current = false;
    setVisible(false); setLoading(Boolean(ownerId)); setUserType(''); setInterests(''); setGoalTitle(''); setGoalArea('research'); setBusy(false); setError(''); setNotice(''); setGoalConfirmed(false); setProfileReady(false);
    if (!ownerId) return undefined;
    let active = true;
    const cancelled = () => !active || request !== generation.current;
    try {
      if (window.localStorage.getItem(skippedKey(ownerId)) === '1') { setLoading(false); return () => { active = false; }; }
    } catch { /* The canonical profile marker remains the cross-device source of truth. */ }
    base44.auth.me().then(profile => {
      if (cancelled()) return;
      if (profile?.id !== ownerId) throw new Error('Profile owner could not be verified.');
      setProfileReady(true);
      const completed = Boolean(profile?.onboarding_completed_at || profile?.user_type);
      setVisible(!completed);
      setUserType(profile?.user_type || '');
      setInterests(typeof profile?.research_interests === 'string' ? profile.research_interests : '');
    }).catch(() => {
      if (!cancelled()) { setVisible(true); setError('Your profile could not be checked. Retry or skip onboarding.'); }
    }).finally(() => { if (!cancelled()) setLoading(false); });
    return () => { active = false; generation.current += 1; };
  }, [ownerId, attempt]);

  const skip = async () => {
    if (!ownerId || busyRef.current) return;
    const request = generation.current;
    const isCurrent = () => ownerId === ownerRef.current && request === generation.current;
    busyRef.current = true; setBusy(true); setError('');
    try {
      const completedAt = new Date().toISOString();
      const profile = await base44.auth.updateMe({ onboarding_completed_at: completedAt }, { expectedUserId: ownerId, syncAuthMetadata: false });
      if (!isCurrent()) return;
      if (profile?.id !== ownerId || profile.onboarding_completed_at !== completedAt) throw new Error('Skip not confirmed.');
      setVisible(false);
    } catch (skipError) {
      if (!isCurrent()) return;
      if (['ENTITY_OWNER_CHANGED','SESSION_CHANGED','ENTITY_OWNER_MISMATCH','AUTH_REQUIRED'].includes(skipError?.code)) {
        setError(onboardingFailureMessage(skipError));
        return;
      }
      try {
        window.localStorage.setItem(skippedKey(ownerId), '1');
        setNotice('Onboarding skipped on this device only. Your profile update was not confirmed.');
      } catch {
        setNotice('Onboarding skipped for this session only. Your profile update was not confirmed.');
      }
      setVisible(false);
    } finally {
      if (isCurrent()) { setBusy(false); busyRef.current = false; }
    }
  };

  const save = async event => {
    event.preventDefault();
    if (!ownerId || !profileReady || !USER_TYPE_OPTIONS.some(option => option.value === userType) || busyRef.current) return;
    const requestOwner = ownerId;
    const request = generation.current;
    const isCurrent = () => requestOwner === ownerRef.current && request === generation.current;
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    let confirmedGoal = goalConfirmed;
    try {
      const title = goalTitle.trim();
      const completedAt = new Date().toISOString();
      await completeOnboarding({
        ownerId: requestOwner, userType, completedAt, isCurrent,
        saveGoal: title && !confirmedGoal ? () => saveOnboardingGoal({ title, area: goalArea }, requestOwner) : null,
        onGoalConfirmed: () => { confirmedGoal = true; setGoalConfirmed(true); },
        saveProfile: options => base44.auth.updateMe({ user_type: userType, ...(interests.trim() ? { research_interests: interests.trim() } : {}), onboarding_completed_at: completedAt }, options),
      });
      if (!isCurrent()) return;
      setVisible(false);
      if (confirmedGoal) setNotice('Your profile and first goal are saved in your workspace.');
      else setNotice('Your profile is saved. Your workspace is ready.');
    } catch (saveError) {
      if (isCurrent()) setError(onboardingFailureMessage(saveError, confirmedGoal));
    } finally {
      if (isCurrent()) { busyRef.current = false; setBusy(false); }
    }
  };

  if (loading || !visible) return notice ? <p role="status" className="eylo-page mx-auto max-w-7xl text-sm text-muted-foreground">{notice}</p> : null;

  return <section className="eylo-page mx-auto max-w-7xl" aria-labelledby="personalized-onboarding-title">
    <form onSubmit={save} className="rounded-2xl border border-primary/20 bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="eylo-eyebrow">A workspace shaped around you</p>
          <h1 id="personalized-onboarding-title" className="mt-1 text-xl font-semibold text-foreground">What would you like to move forward?</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Choose the role closest to your current work, regardless of discipline. Your choice is a profile preference, not an access permission. Add one optional goal to your private Life Goals.</p>
        </div>
        <button type="button" onClick={skip} disabled={busy} className="min-h-10 rounded-lg border border-border px-3 text-sm font-medium disabled:opacity-50">Skip for now</button>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <label className="block text-sm font-medium">I use EYLO as
          <select required value={userType} onChange={event => setUserType(event.target.value)} disabled={busy} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal">
            <option value="">Choose a role</option>
            {USER_TYPE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label} — {option.desc}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium md:col-span-2">What do you study or work on? <span className="font-normal text-muted-foreground">(optional)</span>
          <input value={interests} maxLength={500} onChange={event => setInterests(event.target.value)} disabled={busy} placeholder="For example, medicine, law, engineering, history" className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal" />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">Add multiple fields or interests, separated by commas. You can edit them in Profile.</span>
        </label>
        <label className="block text-sm font-medium md:col-span-2">First goal <span className="font-normal text-muted-foreground">(optional)</span>
          <input value={goalTitle} maxLength={160} onChange={event => setGoalTitle(event.target.value)} disabled={busy || goalConfirmed} placeholder="For example, prepare a lecture or finish a literature review" className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal" />
        </label>
      </div>
      {goalTitle.trim() && <label className="mt-4 block max-w-sm text-sm font-medium">Goal area
        <select value={goalArea} onChange={event => setGoalArea(event.target.value)} disabled={busy || goalConfirmed} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3 font-normal">
          {AREAS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
      {goalConfirmed && <p role="status" className="mt-4 text-sm text-muted-foreground">First goal saved. You can finish your profile now or edit the goal later in Life Goals.</p>}
      {!profileReady && <button type="button" disabled={busy} onClick={() => setAttempt(value => value + 1)} className="mt-4 min-h-11 rounded-lg border border-border px-3 text-sm font-medium">Retry profile check</button>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="mt-4 text-sm text-muted-foreground">{notice}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!profileReady || !userType || busy} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {busy ? <><Loader2 size={16} className="animate-spin" aria-hidden="true"/>Saving…</> : <><Sparkles size={16} aria-hidden="true"/>Save and continue<ArrowRight size={15} aria-hidden="true"/></>}
        </button>
        <span className="text-xs text-muted-foreground">You can edit your role and interests in Profile. No recommendations or persistent memory are enabled by this choice.</span>
      </div>
    </form>
  </section>;
}
