import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { buildUserProfile } from '@/lib/second-brain';
import { markVisit } from '@/lib/eyra-monitor';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { searchOpenAlexWorks } from '@/lib/eyra-api';
import { loadForYouRecommendations, saveForYouRecommendation } from '@/lib/for-you-recommendations.mjs';
import { isSafeLiteratureSourceUrl } from '@/lib/literature-review-protocol.mjs';
import {
  Sparkles, Users, Brain, ChevronRight, Lightbulb, Award, BookmarkPlus, Loader2, RefreshCw
} from 'lucide-react';
import EyraDigitalTwin from '@/components/eyra/EyraDigitalTwin';
import DailyMissions from '@/components/eyra/DailyMissions';
import WhileYouWereAway from '@/components/eyra/WhileYouWereAway';
import LiveIntelligenceFeed from '@/components/monitoring/LiveIntelligenceFeed';
import ServiceStatus from '@/components/system/ServiceStatus';

export default function ForYou() {
  const { user } = useAuth();
  return <ForYouWorkspace key={user?.id || 'anonymous'} ownerId={user?.id || ''} />;
}

function ForYouWorkspace({ ownerId }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadNotice, setLoadNotice] = useState('');
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationState, setRecommendationState] = useState('idle');
  const [recommendationNotice, setRecommendationNotice] = useState('');
  const [savingIds, setSavingIds] = useState(() => new Set());
  const [savedIds, setSavedIds] = useState(() => new Set());
  const recommendationController = useRef(null);
  const recommendationEpoch = useRef(0);

  useEffect(() => {
    let visitTimer;
    let active = true;
    setProfile(null);
    setLoading(true);
    setLoadNotice('');
    buildUserProfile().then(p => {
      if (!active) return;
      // buildUserProfile aggregates owner-scoped entities; never publish its
      // result unless the authenticated profile matches the mounted owner.
      if (!ownerId || p?.user?.id !== ownerId) {
        setProfile(null);
        return;
      }
      setProfile(p);
      if (p.workspaceStatus === 'partial') {
        setLoadNotice('Some saved workspace data is temporarily unavailable. Live discovery and Ask EYRA remain available.');
      }
      visitTimer = window.setTimeout(() => markVisit(), 3000);
    }).catch(() => {
      if (!active) return;
      setProfile(null);
      setLoadNotice('Saved workspace data is temporarily unavailable. You can still search live sources and use Ask EYRA.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      window.clearTimeout(visitTimer);
    };
  }, [ownerId]);

  const loadRecommendations = useCallback(async () => {
    recommendationController.current?.abort();
    const controller = new AbortController();
    recommendationController.current = controller;
    const epoch = ++recommendationEpoch.current;
    setRecommendationState('loading');
    setRecommendationNotice('');
    setRecommendations([]);
    try {
      const result = await loadForYouRecommendations(profile, {
        signal: controller.signal,
        search: (query, { limit, sort, signal }) => searchOpenAlexWorks(query, limit, sort, { throwOnError: true, signal }),
      });
      if (controller.signal.aborted || epoch !== recommendationEpoch.current) return;
      setRecommendations(result.items);
      if (result.failedCount === result.queryCount && result.queryCount > 0) {
        setRecommendationState('error');
        setRecommendationNotice('Live recommendations are temporarily unavailable. Try again shortly.');
      } else if (result.failedCount > 0) {
        setRecommendationState(result.items.length ? 'ready' : 'empty');
        setRecommendationNotice('Some searches could not be completed; available results are shown.');
      } else {
        setRecommendationState(result.items.length ? 'ready' : 'empty');
      }
    } catch {
      if (controller.signal.aborted || epoch !== recommendationEpoch.current) return;
      setRecommendationState('error');
      setRecommendationNotice('Live recommendations are temporarily unavailable. Try again shortly.');
    }
  }, [profile]);

  useEffect(() => {
    if (!profile || profile.user?.id !== ownerId) return undefined;
    loadRecommendations();
    return () => {
      recommendationEpoch.current += 1;
      recommendationController.current?.abort();
    };
  }, [loadRecommendations, ownerId, profile]);

  const saveRecommendation = async (paper) => {
    const id = paper.id || paper.doi || paper.title;
    if (!ownerId || savingIds.has(id) || savedIds.has(id)) return;
    setSavingIds(previous => new Set(previous).add(id));
    try {
      await saveForYouRecommendation({ entities: base44.entities, paper, expectedOwnerId: ownerId });
      if (ownerId === profile?.user?.id) setSavedIds(previous => new Set(previous).add(id));
    } catch {
      setRecommendationNotice('This paper could not be saved to your Library. Try again.');
    } finally {
      setSavingIds(previous => { const next = new Set(previous); next.delete(id); return next; });
    }
  };

  useEffect(() => () => recommendationController.current?.abort(), []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-12 h-12 rounded-2xl eyra-gradient flex items-center justify-center mx-auto mb-4 animate-pulse-glow">
            <Sparkles size={20} className="text-white" />
          </div>
          <p className="text-sm font-medium">Loading your EYRA workspace...</p>
          <p className="text-xs text-muted-foreground mt-1">Preparing saved projects, searches and source checks</p>
        </div>
      </div>
    );
  }

  const activeProjects = profile?.activeProjects || [];
  const searches = profile?.searches || [];
  const activeProject = activeProjects[0];

  return (
    <div className="eylo-page max-w-4xl">

      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <h1 className="eylo-page-heading">For you</h1>
        <ServiceStatus />
      </div>

      {loadNotice && (
        <div role="status" className="mb-5 rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs text-amber-100">
          {loadNotice}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Main feed */}
        <div className="lg:col-span-2 space-y-5">
          <LiveIntelligenceFeed />

          <section aria-labelledby="for-you-research-heading" className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 id="for-you-research-heading" className="font-semibold text-sm">Recommended research</h2>
                <p className="text-xs text-muted-foreground mt-1">Recent papers matched to your interests and active projects.</p>
              </div>
              <button type="button" onClick={loadRecommendations} disabled={!profile || recommendationState === 'loading'} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs disabled:opacity-50" aria-label="Refresh recommendations">
                {recommendationState === 'loading' ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                Refresh
              </button>
            </div>
            {recommendationNotice && <p role="status" className="mb-3 text-xs text-amber-200">{recommendationNotice}</p>}
            {recommendationState === 'loading' && <p className="text-xs text-muted-foreground">Searching scholarly sources…</p>}
            {recommendationState === 'empty' && <p className="text-xs text-muted-foreground">No recommendations yet. Add research interests or an active project to personalize discovery.</p>}
            {recommendationState === 'error' && <button type="button" onClick={loadRecommendations} className="text-xs font-medium text-primary">Retry live search</button>}
            <div className="space-y-3">
              {recommendations.map((paper) => {
                const id = paper.id || paper.doi || paper.title;
                return <article key={id} className="border-t border-border/70 pt-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium leading-snug">{isSafeLiteratureSourceUrl(paper.url) ? <a href={paper.url} target="_blank" rel="noreferrer" className="hover:underline">{paper.title}</a> : paper.title}</h3>
                      <p className="mt-1 text-[11px] text-muted-foreground">{[paper.authors, paper.year, paper.source || 'OpenAlex'].filter(Boolean).join(' · ')}</p>
                      {paper.summary && <p className="mt-2 text-xs text-muted-foreground line-clamp-3">{paper.summary}</p>}
                    </div>
                    <button type="button" onClick={() => saveRecommendation(paper)} disabled={!ownerId || savingIds.has(id) || savedIds.has(id)} className="inline-flex flex-shrink-0 items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-[11px] disabled:opacity-50" aria-label={`Save ${paper.title} to Library`}>
                      {savingIds.has(id) ? <Loader2 size={12} className="animate-spin" /> : <BookmarkPlus size={12} />}
                      {savedIds.has(id) ? 'Saved' : 'Save'}
                    </button>
                  </div>
                </article>;
              })}
            </div>
          </section>

          {/* WHILE YOU WERE AWAY — primary section */}
          {(activeProjects.length > 0 || searches.length > 0) ? (
            <WhileYouWereAway
              projects={activeProjects}
              searchHistory={searches}
            />
          ) : (
            <div className="p-8 rounded-2xl border border-dashed border-border text-center">
              <div className="w-14 h-14 rounded-2xl eyra-gradient flex items-center justify-center mx-auto mb-4 animate-pulse-glow">
                <Sparkles size={20} className="text-white" />
              </div>
              <h3 className="font-semibold text-sm mb-2">EYRA needs a project to monitor</h3>
              <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed mb-4">
                Create a project. When you open this workspace, EYRA checks OpenAlex, arXiv, and Europe PMC for relevant papers and researchers. Funding watchlists query official grant records.
              </p>
              <div className="flex items-center justify-center gap-3 flex-wrap">
                <Link to="/projects" className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold">Create a Project</Link>
                <Link to="/home" className="px-4 py-2 rounded-xl border border-border text-xs font-medium">Discover Research</Link>
              </div>
            </div>
          )}

          {/* Digital Twin for active project */}
          {activeProject && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60 mb-2 px-1">
                Project Twin · {activeProject.title}
              </p>
              <EyraDigitalTwin project={activeProject} />
            </div>
          )}

          {/* Daily Missions */}
          {activeProjects.length > 0 && (
            <DailyMissions projects={activeProjects} ownerId={profile?.user?.id} />
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">

          {/* Second Brain stats */}
          {profile && (
            <div className="p-4 rounded-xl border border-border bg-card">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60 mb-3">Workspace Signals</p>
              <div className="grid grid-cols-3 gap-2 mb-3">
                {[
                  { label: 'Projects', value: profile.stats.projects },
                  { label: 'Papers', value: profile.stats.papers },
                  { label: 'Funding', value: profile.stats.opportunities },
                ].map(s => (
                  <div key={s.label} className="text-center p-2 rounded-lg bg-secondary/30">
                    <p className="font-bold text-sm font-heading">{s.value}</p>
                    <p className="text-[10px] text-muted-foreground">{s.label}</p>
                  </div>
                ))}
              </div>
              <p className="text-[9px] text-muted-foreground mt-2 text-center">
                Exact counts from your saved workspace
              </p>
            </div>
          )}

          {/* Data sources */}
          <div className="p-4 rounded-xl border border-border bg-card">
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60 mb-3">On-demand Retrieval Sources</p>
            <div className="space-y-2">
              {[
                { name: 'OpenAlex', desc: 'Papers · Researchers · Institutions' },
                { name: 'arXiv', desc: 'Preprints · Latest research' },
                { name: 'Europe PMC', desc: 'Biomedical · Life sciences' },
                { name: 'Grants.gov', desc: 'Official grants · Deadlines' },
                { name: 'Crossref', desc: 'DOIs · Publication metadata' },
              ].map(src => (
                <div key={src.name} className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-primary" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-medium text-foreground">{src.name}</p>
                    <p className="text-[9px] text-muted-foreground">{src.desc}</p>
                  </div>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">On demand</span>
                </div>
              ))}
            </div>
          </div>

          {/* Quick nav */}
          <div className="space-y-1">
            {[
              { label: 'Executive Briefing', desc: 'Board-level strategy', href: '/briefing', icon: Brain },
              { label: 'Opportunity Radar', desc: 'Find grants & funding', href: '/radar', icon: Award },
              { label: 'Idea Vault', desc: 'Capture & develop ideas', href: '/ideas', icon: Lightbulb },
              { label: 'Dream Team', desc: 'Find collaborators', href: '/labs/team', icon: Users },
            ].map(a => {
              const Icon = a.icon;
              return (
                <Link key={a.href} to={a.href}>
                  <div className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-secondary/50 transition-colors group">
                    <div className="w-7 h-7 rounded-lg bg-secondary flex items-center justify-center flex-shrink-0">
                      <Icon size={12} className="text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-foreground">{a.label}</p>
                      <p className="text-[10px] text-muted-foreground">{a.desc}</p>
                    </div>
                    <ChevronRight size={11} className="text-muted-foreground/30 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
