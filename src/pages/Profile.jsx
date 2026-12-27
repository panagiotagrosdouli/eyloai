import { EyraOrb } from '@/components/brand/BrandLogo';
import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { getUsableSession } from '@/lib/supabaseClient';
import { base44 } from '@/api/base44Client';
import {
  FileText, Users, Award, FolderOpen, TrendingUp,
  Edit2, Check
} from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { USER_TYPE_OPTIONS } from '@/lib/persona';
import { getPersonaJourney } from '@/lib/persona-journeys.mjs';

const PROFILE_FIELDS = [
  { key: 'bio', label: 'Bio', placeholder: 'Describe your research focus and goals...', multiline: true },
  { key: 'research_interests', label: 'Research Interests', placeholder: 'e.g. AI, climate tech, quantum computing...' },
  { key: 'skills', label: 'Skills', placeholder: 'e.g. Machine Learning, Python, Grant Writing...' },
  { key: 'organization', label: 'University / Organization', placeholder: 'e.g. MIT, Fraunhofer Institute...' },
  { key: 'country', label: 'Country', placeholder: 'e.g. Germany, USA, France...' },
  { key: 'career_goal', label: 'Career Goal', placeholder: 'e.g. Launch a research startup, become a research lead...' },
  { key: 'startup_interest', label: 'Startup Interest', placeholder: 'e.g. Healthtech, CleanTech, None...' },
];

const ACHIEVEMENTS = [
  { label: 'First Discovery', test: (s) => s.searches >= 1, icon: '🔭' },
  { label: 'First Project', test: (s) => s.projects >= 1, icon: '🚀' },
  { label: 'Researcher', test: (s) => s.researchers >= 1, icon: '👥' },
  { label: 'Grant Hunter', test: (s) => s.opportunities >= 1, icon: '🏆' },
  { label: 'Knowledge Builder', test: (s) => s.papers >= 5, icon: '📚' },
  { label: 'Innovator', test: (s) => s.projects >= 3, icon: '💡' },
  { label: 'Explorer', test: (s) => s.searches >= 10, icon: '🌍' },
  { label: 'Power User', test: (s) => s.searches >= 25, icon: '⚡' },
];

const profileForm = profile => {
  const field = key => typeof profile?.[key] === 'string' ? profile[key] : '';
  return {
    bio: field('bio'), skills: field('skills'), research_interests: field('research_interests'),
    organization: field('organization'), country: field('country'), career_goal: field('career_goal'),
    startup_interest: field('startup_interest'), user_type: field('user_type'),
  };
};
const emptyStats = { papers: null, researchers: null, opportunities: null, projects: null, searches: null };

export default function Profile() {
  const { user } = useAuth();
  if (!user?.id) return <div className="eylo-page">Sign in to open your private profile.</div>;
  return <OwnedProfile key={user.id} ownerId={user.id} />;
}

function OwnedProfile({ ownerId }) {
  const alive = useRef(true);
  const operationRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(emptyStats);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState({ bio: '', skills: '', research_interests: '', organization: '', country: '', career_goal: '', startup_interest: '', user_type: '' });
  const { toast } = useToast();

  useEffect(() => {
    alive.current = true;
    void loadData();
    return () => { alive.current = false; operationRef.current = null; };
  }, [ownerId]);

  const loadData = async () => {
    if (!alive.current || operationRef.current) return;
    const operation = {}; operationRef.current = operation;
    const current = () => alive.current && operationRef.current === operation;
    setLoading(true); setLoadError('');
    try {
      await getUsableSession({ required: true, validate: true, expectedUserId: ownerId });
      const me = await base44.auth.me();
      if (me?.id !== ownerId) throw new Error('Profile owner could not be verified.');
      const results = await Promise.allSettled([
        base44.entities.SavedPaper.list('-created_date', 999, ownerId),
        base44.entities.SavedResearcher.list('-created_date', 999, ownerId),
        base44.entities.SavedOpportunity.list('-created_date', 999, ownerId),
        base44.entities.Project.list('-created_date', 999, ownerId),
        base44.entities.SearchHistory.list('-created_date', 999, ownerId),
      ]);
      await getUsableSession({ required: true, validate: true, expectedUserId: ownerId });
      if (!current()) return;
      const [papers, researchers, opportunities, projects, searches] = results.map(result => result.status === 'fulfilled' && Array.isArray(result.value) ? result.value.length : null);
      const failures = [papers, researchers, opportunities, projects, searches].filter(value => value === null).length;
      if (failures) setLoadError(`${failures} activity collection(s) could not be counted.`);
      setUser(me); setForm(profileForm(me));
      setStats({ papers, researchers, opportunities, projects, searches });
    } catch (error) {
      if (current()) { setUser(null); setStats(emptyStats); setLoadError(error?.message || 'Profile could not be loaded.'); }
    } finally {
      if (current()) { operationRef.current = null; setLoading(false); }
    }
  };

  const saveProfile = async () => {
    if (!alive.current || operationRef.current || !editing || user?.id !== ownerId) return;
    const operation = {}; operationRef.current = operation;
    const current = () => alive.current && operationRef.current === operation;
    const baseline = profileForm(user);
    const patch = Object.fromEntries(Object.entries(form).filter(([key, value]) => value !== baseline[key]));
    if (!Object.keys(patch).length) { operationRef.current = null; setEditing(false); return; }
    setSaving(true);
    try {
      const saved = await base44.auth.updateMe(patch, { expectedUserId: ownerId, syncAuthMetadata: false });
      if (!current()) return;
      if (saved?.id !== ownerId || Object.entries(patch).some(([key, value]) => saved[key] !== value)) throw new Error('Profile save could not be confirmed.');
      setUser(saved); setForm(profileForm(saved)); setEditing(false);
      toast({ title: 'Profile updated' });
    } catch (error) {
      if (current()) toast({ title: 'Could not update profile', description: error?.message || 'Please try again.', variant: 'destructive' });
    } finally {
      if (current()) { operationRef.current = null; setSaving(false); }
    }
  };

  const profileComplete = PROFILE_FIELDS.filter(f => form[f.key]?.trim()).length;
  const profilePct = Math.round((profileComplete / PROFILE_FIELDS.length) * 100);
  const personaJourney = getPersonaJourney(form.user_type);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-6 h-6 border-2 border-border border-t-primary rounded-full animate-spin motion-reduce:animate-none" />
      </div>
    );
  }

  if (!user) return <div className="eylo-page"><h1 className="eylo-page-heading">Profile</h1><p role="alert">{loadError || 'Profile is unavailable.'}</p><button type="button" onClick={loadData} className="mt-3 underline">Retry profile</button></div>;

  return (
    <div className="eylo-page max-w-6xl">
      <div className="mb-8 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <h1 className="eylo-page-heading">Profile</h1>
      </div>

      {loadError && <div role="status" className="mb-5 rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-foreground">{loadError}</div>}

      <div className="grid gap-6 xl:grid-cols-3">

        {/* Left — identity card */}
        <div className="space-y-4">
          <div className="p-6 rounded-2xl border border-border bg-card">
            {/* Avatar */}
            <div className="flex items-center gap-4 mb-5">
              <div className="w-14 h-14 rounded-2xl eyra-gradient flex items-center justify-center flex-shrink-0">
                <span className="text-white text-xl font-bold">
                  {(user?.full_name || user?.email || 'U')[0].toUpperCase()}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="font-semibold text-base text-foreground">{user?.full_name || 'Researcher'}</h2>
                <p className="break-all text-xs text-muted-foreground">{user?.email}</p>
              </div>
              <button
                disabled={saving} aria-label={editing ? 'Save profile changes' : 'Edit profile'} onClick={() => editing ? saveProfile() : setEditing(true)}
                className={`p-2 rounded-lg transition-colors flex-shrink-0 ${editing ? 'bg-primary/10 text-primary' : 'hover:bg-secondary text-muted-foreground'}`}
              >
                {editing ? <Check size={14} /> : <Edit2 size={14} />}
              </button>
            </div>

            {/* Profile completion */}
            {!editing && profilePct < 100 && (
              <div className="mb-4 p-3 rounded-xl bg-secondary/50 border border-border/50">
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-[10px] font-semibold text-muted-foreground">Profile completeness</p>
                  <p className="text-[10px] font-bold text-primary">{profilePct}%</p>
                </div>
                <div className="h-1 rounded-full bg-border overflow-hidden">
                  <div className="h-full eyra-gradient rounded-full transition-all" style={{ width: `${profilePct}%` }} />
                </div>
                <p className="text-[10px] text-muted-foreground mt-1.5">
                  Complete your profile so EYRA can personalize funding & researcher recommendations.
                </p>
              </div>
            )}

            {/* User type */}
            <div className="mb-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">I am a...</p>
              {editing ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {USER_TYPE_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={saving} onClick={() => setForm(f => ({ ...f, user_type: opt.value }))}
                      className={`flex min-h-11 items-center gap-2 px-2.5 py-2 rounded-lg border text-left text-xs transition-colors motion-reduce:transition-none ${
                        form.user_type === opt.value
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-secondary/20 text-muted-foreground hover:border-primary/30'
                      }`}
                    >
                      <span>{opt.emoji}</span>
                      <span className="font-medium">{opt.label}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {USER_TYPE_OPTIONS.find(o => o.value === form.user_type)
                    ? <span>{USER_TYPE_OPTIONS.find(o => o.value === form.user_type).emoji} {USER_TYPE_OPTIONS.find(o => o.value === form.user_type).label}</span>
                    : <span className="italic opacity-40 text-[10px]">Not set — click edit to add</span>}
                </p>
              )}
            </div>

            <div className="mb-5 rounded-xl border border-primary/20 bg-primary/[0.04] p-3" aria-label={`${personaJourney.label} EYLO path`}>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">Your EYLO path</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{personaJourney.audience}</p>
              <ol className="mt-3 space-y-2">
                {personaJourney.stages.slice(0, 3).map((stage, index) => (
                  <li key={stage.label} className="flex items-start gap-2 text-xs text-foreground">
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">{index + 1}</span>
                    <span className="pt-0.5">{stage.label}</span>
                  </li>
                ))}
              </ol>
              <Link to={personaJourney.stages[0].href} className="mt-3 inline-flex min-h-9 items-center text-xs font-semibold text-primary hover:underline">Open your first step</Link>
            </div>

            {/* Fields */}
            <div className="space-y-3">
              {PROFILE_FIELDS.map(field => (
                <div key={field.key}>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">{field.label}</p>
                  {editing ? (
                    field.multiline ? (
                      <textarea
                        value={form[field.key]} disabled={saving} aria-label={field.label}
                        onChange={e => setForm(f => ({ ...f, [field.key]: e.target.value }))}
                        placeholder={field.placeholder}
                        rows={2}
                        className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 resize-none"
                      />
                    ) : (
                      <input
                        value={form[field.key]} disabled={saving} aria-label={field.label}
                        onChange={e => setForm(f => ({ ...f, [field.key]: e.target.value }))}
                        placeholder={field.placeholder}
                        className="w-full px-3 py-2 rounded-lg border border-border bg-secondary text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                      />
                    )
                  ) : (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {form[field.key] || <span className="italic opacity-40 text-[10px]">Not set — click edit to add</span>}
                    </p>
                  )}
                </div>
              ))}

              {editing && (
                <div className="flex gap-2 pt-2">
                  <button onClick={saveProfile} disabled={saving} className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold">
                    Save Profile
                  </button>
                  <button disabled={saving} onClick={() => { setForm(profileForm(user)); setEditing(false); }} className="px-4 py-2.5 rounded-xl border border-border text-xs text-muted-foreground hover:bg-secondary transition-colors">
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right — exact activity and achievements */}
        <div className="lg:col-span-2 space-y-5">
          <section aria-labelledby="academic-identity-heading" className="rounded-2xl border border-border bg-card p-5 sm:p-7">
            <p className="text-xs font-medium text-muted-foreground">Private academic identity</p>
            <h2 id="academic-identity-heading" className="mt-2 text-2xl font-semibold tracking-tight">{user.full_name || 'Researcher'}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{[user.organization, user.country].filter(Boolean).join(' · ') || 'Add your academic affiliation and country.'}</p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div><h3 className="text-sm font-semibold">Research focus</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{user.bio || 'Add your research focus in Edit profile.'}</p></div>
              <div><h3 className="text-sm font-semibold">Research interests</h3><div className="mt-2 flex flex-wrap gap-2">{String(user.research_interests || '').split(/[,;\n]/).map(value => value.trim()).filter(Boolean).slice(0, 20).map((value, index) => <span key={index} className="rounded-md border border-border bg-secondary/30 px-2.5 py-1 text-xs break-all">{value}</span>)}</div>{!user.research_interests && <p className="text-sm text-muted-foreground">Add your research interests in Edit profile.</p>}</div>
            </div>
            <div className="mt-6 flex flex-wrap gap-3 border-t border-border pt-5">
              <Link to="/cv-builder" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"><FileText size={16} aria-hidden="true" /> Academic CV</Link>
              <Link to="/researchers" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium"><Users size={16} aria-hidden="true" /> Find collaborators</Link>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">This summary uses your saved profile information. It is not a public or institution-verified profile.</p>
          </section>
          {/* Activity stats */}
          <div><h2 className="text-sm font-semibold text-foreground">Workspace activity</h2><p className="mt-1 text-xs text-muted-foreground">Up to 999 recent records per collection. Unavailable counts are not zero.</p></div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Papers', value: stats.papers, icon: FileText, color: 'text-primary' },
              { label: 'Researchers', value: stats.researchers, icon: Users, color: 'text-accent' },
              { label: 'Projects', value: stats.projects, icon: FolderOpen, color: 'text-chart-4' },
              { label: 'Discoveries', value: stats.searches, icon: TrendingUp, color: 'text-chart-3' },
            ].map(s => {
              const Icon = s.icon;
              return (
                <div key={s.label} className="p-4 rounded-xl border border-border bg-card text-center">
                  <Icon size={15} className={`${s.color} mx-auto mb-2`} />
                  <div className="font-bold text-xl font-heading">{s.value === null ? '—' : s.value >= 999 ? '999+' : s.value}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{s.label}</div>
                </div>
              );
            })}
          </div>

          {/* Achievements */}
          <div className="p-6 rounded-2xl border border-border bg-card">
            <div className="flex items-center gap-2 mb-4">
              <Award size={13} className="text-primary" />
              <h3 className="font-semibold text-sm text-foreground">Achievements</h3>
              <span className="text-[10px] text-muted-foreground ml-1">
                {ACHIEVEMENTS.filter(a => a.test(stats)).length} / {ACHIEVEMENTS.length} confirmed unlocked
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {ACHIEVEMENTS.map(a => {
                const unlocked = a.test(stats);
                return (
                  <div key={a.label}
                    className={`p-3.5 rounded-xl border text-center transition-all ${
                      unlocked ? 'border-primary/25 bg-primary/5' : 'border-border/30 bg-secondary/20 opacity-35'
                    }`}
                  >
                    <div className="text-2xl mb-1.5">{a.icon}</div>
                    <p className="text-[10px] font-medium text-foreground leading-tight">{a.label}</p>
                    {unlocked && <p className="text-[9px] text-primary mt-0.5">Unlocked</p>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* EYRA tip */}
          {profilePct < 70 && (
            <div className="p-4 rounded-xl border border-primary/15 bg-primary/5 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg overflow-hidden bg-white flex-shrink-0">
                <EyraOrb className="w-full h-full" decorative={false} />
              </div>
              <div>
                <p className="text-xs font-semibold text-foreground mb-0.5">Complete your profile</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  EYRA uses your research interests, skills, and career goals to personalize funding recommendations, collaborator suggestions, and opportunity matches.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
