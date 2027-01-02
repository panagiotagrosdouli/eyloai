import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { buildUserProfile } from '@/lib/second-brain';
import { markVisit } from '@/lib/eyra-monitor';
import {
  Sparkles, Users, Brain, ChevronRight, Lightbulb, Award
} from 'lucide-react';
import EyraDigitalTwin from '@/components/eyra/EyraDigitalTwin';
import DailyMissions from '@/components/eyra/DailyMissions';
import WhileYouWereAway from '@/components/eyra/WhileYouWereAway';
import LiveIntelligenceFeed from '@/components/monitoring/LiveIntelligenceFeed';
import ServiceStatus from '@/components/system/ServiceStatus';
import ForYouSearchSuggestions from '@/components/eyra/ForYouSearchSuggestions';
import { monitoringStore } from '@/lib/monitoring-service';

export default function ForYou() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadNotice, setLoadNotice] = useState('');
  const [dailyBriefing, setDailyBriefing] = useState(null);
  useEffect(() => {
    let visitTimer;
    let active = true;
    buildUserProfile().then(p => {
      if (!active) return;
      setProfile(p);
      if (p.workspaceStatus === 'partial') {
        setLoadNotice('Some saved workspace data is temporarily unavailable. Live discovery and Ask EYRA remain available.');
      }
      visitTimer = window.setTimeout(() => markVisit(), 3000);
    }).catch(() => {
      if (!active) return;
      setProfile({
        activeProjects: [],
        searches: [],
        stats: { projects: 0, papers: 0, opportunities: 0, activityScore: 0 },
      });
      setLoadNotice('Saved workspace data is temporarily unavailable. You can still search live sources and use Ask EYRA.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      window.clearTimeout(visitTimer);
    };
  }, []);

  useEffect(() => {
    const refresh = () => {
      const latest = monitoringStore.notifications()
        .filter(item => item?.type === 'daily_briefing' && item?.dismissed !== true)
        .sort((a, b) => String(b?.createdAt || b?.created_date || '').localeCompare(String(a?.createdAt || a?.created_date || '')))[0] || null;
      setDailyBriefing(latest);
    };
    refresh();
    return monitoringStore.subscribe(refresh);
  }, []);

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
        <div role="status" className="mb-5 rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs text-amber-800 dark:text-amber-100">
          {loadNotice}
        </div>
      )}

      {dailyBriefing && (
        <section aria-labelledby="daily-briefing-heading" className="mb-5 rounded-2xl border border-primary/25 bg-primary/5 p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Scheduled EYRA briefing</p>
              <h2 id="daily-briefing-heading" className="mt-1 text-base font-semibold text-foreground">{dailyBriefing.title || 'Your EYRA daily briefing'}</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{dailyBriefing.message}</p>
              <p className="mt-3 text-[11px] text-muted-foreground">Source: {dailyBriefing.source || 'EYLO workspace records'} · Confidence: {dailyBriefing.confidence || 'LOW'}</p>
            </div>
            <Link to="/notifications" className="shrink-0 rounded-xl border border-primary/30 bg-background px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10">Open notifications</Link>
          </div>
        </section>
      )}

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Main feed */}
        <div className="lg:col-span-2 space-y-5">
          <ForYouSearchSuggestions />
          <LiveIntelligenceFeed />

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
