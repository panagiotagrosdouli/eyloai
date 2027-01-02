import { EyraOrb } from '@/components/brand/BrandLogo';
import '@/components/layout/premium-research-surfaces.css';
import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus, FolderOpen, ChevronRight, Trash2, Sparkles, Scale,
  Clock, X, ArrowRight, LayoutTemplate, Search
} from 'lucide-react';
import ProjectTemplates from '@/components/projects/ProjectTemplates';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '@/components/ui/use-toast';
import moment from 'moment';
import { getResearchIdeaForNewProject } from '@/lib/discovery/workspaceSignup';
import { useAuth } from '@/lib/AuthContext';
import { useWorkspaceSyncRefresh } from '@/lib/use-workspace-sync-refresh';
import SearchAllLink from '@/components/search/SearchAllLink';

const PROJECT_PAGE_SIZE = 100;

const STATUS_CONFIG = {
  planning: { label: 'Planning', color: 'bg-secondary text-muted-foreground' },
  active: { label: 'Active', color: 'bg-green-500/15 text-green-400' },
  paused: { label: 'Paused', color: 'bg-amber-500/15 text-amber-400' },
  completed: { label: 'Completed', color: 'bg-primary/15 text-primary' },
};

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'planning', label: 'Planning' },
  { key: 'paused', label: 'Paused' },
  { key: 'completed', label: 'Completed' },
];

export default function Projects() {
  const { user } = useAuth();
  if (!user?.id) return <div className="eylo-page">Sign in to open your private projects.</div>;
  return <OwnedProjects key={user.id} user={user} />;
}

function OwnedProjects({ user }) {
  const active = useRef(true);
  const loadEpoch = useRef(0);
  const mutation = useRef(null);
  const [uncertainCreate, setUncertainCreate] = useState(false);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [showTemplates, setShowTemplates] = useState(true);
  const [newTitle, setNewTitle] = useState('');
  const [newGoal, setNewGoal] = useState('');
  const [newMilestones, setNewMilestones] = useState('');
  const [newTasks, setNewTasks] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [hasMoreProjects, setHasMoreProjects] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  useEffect(() => {
    active.current = true;
    setProjects([]);
    setHasMoreProjects(false);
    setLoadingMore(false);
    if (user?.id) void loadProjects(user.id);
    else setLoading(false);
    return () => { active.current = false; loadEpoch.current += 1; mutation.current = null; };
  }, [user?.id]);

  useWorkspaceSyncRefresh(user?.id, ['projects'], () => { void loadProjects(user?.id); });

  useEffect(() => {
    setSearchTerm(searchParams.get('q') || '');
    if (searchParams.get('new') !== '1') return;
    setShowNew(true);
    const idea = getResearchIdeaForNewProject(searchParams);
    if (idea) {
      setNewTitle(current => current.trim() ? current : idea.slice(0, 80));
      setNewGoal(current => current.trim() ? current : idea);
    }
    const next = new URLSearchParams(searchParams);
    next.delete('new');
    next.delete('idea');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const loadProjects = async (ownerId = user?.id) => {
    if (!ownerId || ownerId !== user?.id || !active.current) return;
    const epoch = ++loadEpoch.current;
    setLoadingMore(false);
    setLoading(true);
    setLoadError('');
    try {
      const page = await base44.entities.Project.listPage('-updated_date', PROJECT_PAGE_SIZE, 0, ownerId);
      if (ownerId !== user?.id || !active.current || epoch !== loadEpoch.current) return;
      setProjects(page.items);
      setHasMoreProjects(page.hasMore);
    } catch (failure) {
      if (ownerId !== user?.id || !active.current || epoch !== loadEpoch.current) return;
      setProjects([]);
      setHasMoreProjects(false);
      setLoadError(failure?.message || 'Projects could not be loaded.');
    } finally {
      if (ownerId === user?.id && active.current && epoch === loadEpoch.current) setLoading(false);
    }
  };

  const loadOlderProjects = async () => {
    const ownerId = user?.id;
    if (!ownerId || !active.current || loading || loadingMore || !hasMoreProjects) return;
    const epoch = ++loadEpoch.current;
    setLoadingMore(true);
    setLoadError('');
    try {
      const page = await base44.entities.Project.listPage('-updated_date', PROJECT_PAGE_SIZE, projects.length, ownerId);
      if (ownerId !== user?.id || !active.current || epoch !== loadEpoch.current) return;
      setProjects(current => {
        const existingIds = new Set(current.map(project => project.id));
        return [...current, ...page.items.filter(project => !existingIds.has(project.id))];
      });
      setHasMoreProjects(page.hasMore);
    } catch (failure) {
      if (ownerId !== user?.id || !active.current || epoch !== loadEpoch.current) return;
      setLoadError(failure?.message || 'Older projects could not be loaded.');
    } finally {
      if (ownerId === user?.id && active.current && epoch === loadEpoch.current) setLoadingMore(false);
    }
  };

  const createProject = async () => {
    if (!active.current || mutation.current || uncertainCreate || !newTitle.trim() || !newGoal.trim()) return;
    const ownerId = user.id;
    const operation = {};
    mutation.current = operation;
    setWorking(true);
    setError('');
    try {
      const payload = { title: newTitle.trim(), goal: newGoal.trim(), milestones: newMilestones.trim(), tasks: newTasks.trim(), status: 'active' };
      const saved = await base44.entities.Project.create(payload, ownerId);
      if (!active.current || mutation.current !== operation) return;
      if (typeof saved?.id !== 'string' || !saved.id || Object.keys(payload).some(key => saved[key] !== payload[key])) {
        throw new Error('Project creation receipt could not be verified.');
      }
      setNewTitle(''); setNewGoal(''); setNewMilestones(''); setNewTasks('');
      setSelectedTemplate(null); setShowTemplates(true); setShowNew(false);
      await loadProjects(ownerId);
      if (active.current && mutation.current === operation) toast({ title: 'Project created' });
    } catch (createError) {
      if (!active.current || mutation.current !== operation) return;
      setError('Project creation could not be confirmed. Your draft is retained. Check saved projects before retrying.');
      setUncertainCreate(true);
    } finally {
      if (mutation.current === operation) { mutation.current = null; setWorking(false); }
    }
  };

  const reviewCreate = async () => {
    if (!active.current || mutation.current || !uncertainCreate) return;
    await loadProjects(user.id);
    // Refresh alone is not proof of non-creation: the list is bounded.
    if (active.current && window.confirm('Have you checked saved projects, including older entries, for the previous creation? Retrying may create a duplicate.')) {
      setUncertainCreate(false);
      setError('');
    }
  };

  const applyTemplate = (t) => {
    if (mutation.current || uncertainCreate) return;
    if ((newGoal.trim() || newMilestones.trim() || newTasks.trim()) && !window.confirm('Replace the current goal, milestones and tasks with this template?')) return;
    setSelectedTemplate(t);
    setNewGoal(t.goal);
    setNewMilestones(t.milestones);
    setNewTasks(t.tasks);
    setShowTemplates(false);
  };

  const resetForm = () => {
    if (mutation.current || uncertainCreate) return;
    if ((newTitle.trim() || newGoal.trim() || newMilestones.trim() || newTasks.trim()) && !window.confirm('Discard this project draft?')) return;
    setShowNew(false);
    setSelectedTemplate(null);
    setShowTemplates(true);
    setNewTitle(''); setNewGoal(''); setNewMilestones(''); setNewTasks('');
  };

  const deleteProject = async (id, e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!active.current || mutation.current || !window.confirm('Delete this project? This cannot be undone.')) return;
    const ownerId = user.id;
    const operation = {};
    mutation.current = operation;
    setWorking(true);
    try {
      const receipt = await base44.entities.Project.delete(id, ownerId);
      if (!active.current || mutation.current !== operation) return;
      if (receipt?.id !== id) throw new Error('Deletion receipt could not be verified.');
      await loadProjects(ownerId);
      if (active.current && mutation.current === operation) toast({ title: 'Project deleted' });
    } catch (deleteError) {
      if (!active.current || mutation.current !== operation) return;
      toast({ title: 'Deletion not confirmed', description: 'Reload saved projects before retrying.', variant: 'destructive' });
    } finally {
      if (mutation.current === operation) { mutation.current = null; setWorking(false); }
    }
  };

  const counts = { all: projects.length };
  FILTERS.slice(1).forEach(f => {
    counts[f.key] = projects.filter(p => (p.status || 'planning') === f.key).length;
  });
  const filtered = projects.filter(project => {
    const matchesStatus = filterStatus === 'all' || (project.status || 'planning') === filterStatus;
    const q = searchTerm.trim().toLowerCase();
    const matchesQuery = !q || [project.title, project.goal, project.description, project.milestones, project.tasks]
      .some(value => String(value || '').toLowerCase().includes(q));
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="eylo-page premium-projects-page max-w-5xl">

      {/* Header */}
      <header className="premium-projects-header mb-8 flex flex-wrap items-end justify-between gap-5 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">Research workspace</p>
          <h1 className="eylo-page-heading">Your projects</h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">Organize your research projects.</p>
          <SearchAllLink className="mt-3" />
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-2 eylo-action flex-shrink-0"
        >
          <Plus size={14} aria-hidden="true" /> Create project
        </button>
      </header>

      <section aria-label="Project controls" className="premium-projects-controls mb-8 rounded-2xl border border-border/70 bg-card/60 p-2.5 sm:p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 flex-1 sm:max-w-md">
            <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input type="search" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} placeholder="Search loaded projects..." aria-label="Search loaded projects" className="w-full min-h-11 pl-10 pr-4 rounded-xl border border-border bg-background/70 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          </div>
          {!loading && projects.length > 0 && (
            <p role="status" className="px-2 text-xs text-muted-foreground sm:max-w-xs sm:text-right">
              {projects.length} recent {projects.length === 1 ? 'project' : 'projects'}{hasMoreProjects ? ' loaded' : ''}
            </p>
          )}
        </div>
        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto border-t border-border/60 pt-2 pb-1">
          {FILTERS.map(f => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilterStatus(f.key)}
              aria-pressed={filterStatus === f.key}
              className={`flex min-h-10 items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                filterStatus === f.key
                  ? 'bg-primary/15 text-primary border border-primary/25'
                  : 'text-muted-foreground hover:text-foreground border border-transparent hover:border-border/50'
              }`}
            >
              {f.label}
              <span className="opacity-50 tabular-nums">{loading || (loadError && projects.length === 0) ? '—' : `${counts[f.key] || 0}${hasMoreProjects ? '+' : ''}`}</span>
            </button>
          ))}
        </div>
      </section>

      {(error || loadError) && (
        <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-foreground">
          <span>{loadError || error}</span>
          {loadError && <button type="button" onClick={() => projects.length > 0 ? void loadOlderProjects() : void loadProjects(user.id)} disabled={loading || loadingMore}
            className="min-h-11 rounded-lg border border-destructive/30 px-3 font-semibold transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-50">
            {loading || loadingMore ? 'Retrying…' : 'Retry loading'}
          </button>}
        </div>
      )}

      {/* New Project Form */}
      <AnimatePresence>
        {showNew && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-6 p-6 rounded-2xl border border-primary/20 bg-primary/5"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-sm flex items-center gap-2">
                <Sparkles size={14} className="text-primary" />
                Create a new project
              </h2>
              <button type="button" onClick={resetForm} aria-label="Close new project form" className="grid min-h-11 min-w-11 place-items-center rounded-lg hover:bg-secondary transition-colors">
                <X size={14} className="text-muted-foreground" />
              </button>
            </div>

            {/* Template picker */}
            {showTemplates && (
              <ProjectTemplates disabled={working || uncertainCreate} onSelect={applyTemplate} onClose={() => setShowTemplates(false)} />
            )}

            {/* Selected template badge */}
            {selectedTemplate && !showTemplates && (
              <div className="flex items-center gap-2 mb-4 px-3 py-2 rounded-xl border border-border bg-secondary/40">
                <LayoutTemplate size={12} className="text-primary" />
                <span className="text-xs font-medium text-foreground">Template: {selectedTemplate.label}</span>
                <button onClick={() => setShowTemplates(true)} className="ml-auto min-h-11 px-2 text-sm text-primary hover:underline">Change template</button>
              </div>
            )}

            <div className="space-y-4">
              <label htmlFor="new-project-title" className="block text-sm font-medium text-foreground">Project title <span aria-hidden="true">*</span></label>
              <input
                id="new-project-title"
                disabled={working || uncertainCreate}
                type="text"
                required
                maxLength={180}
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="Project title"
                autoFocus
                className="w-full h-11 px-4 rounded-xl border border-border bg-secondary/60 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-primary/40"
              />
              <label htmlFor="new-project-goal" className="block text-sm font-medium text-foreground">Research goal <span aria-hidden="true">*</span></label>
              <textarea
                id="new-project-goal"
                disabled={working || uncertainCreate}
                required
                value={newGoal}
                onChange={e => setNewGoal(e.target.value)}
                placeholder="What is the goal of this project? EYRA will use this to generate intelligence, find funding, and suggest next steps."
                rows={3}
                className="w-full px-4 py-3 rounded-xl border border-border bg-secondary/60 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-primary/40 resize-none"
              />
              {(newMilestones || newTasks) && (
                <>
                  <label htmlFor="new-project-milestones" className="block text-sm font-medium text-foreground">Milestones</label>
                  <textarea
                    id="new-project-milestones"
                disabled={working || uncertainCreate}
                    value={newMilestones}
                    onChange={e => setNewMilestones(e.target.value)}
                    placeholder="Milestones..."
                    rows={5}
                    className="w-full px-4 py-3 rounded-xl border border-border bg-secondary/60 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/40 resize-none font-mono"
                  />
                  <label htmlFor="new-project-tasks" className="block text-sm font-medium text-foreground">Tasks</label>
                  <textarea
                    id="new-project-tasks"
                disabled={working || uncertainCreate}
                    value={newTasks}
                    onChange={e => setNewTasks(e.target.value)}
                    placeholder="Tasks..."
                    rows={5}
                    className="w-full px-4 py-3 rounded-xl border border-border bg-secondary/60 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/40 resize-none font-mono"
                  />
                </>
              )}
              {uncertainCreate && <button type="button" disabled={working || loading} onClick={() => void reviewCreate()} className="min-h-11 rounded-lg border border-border px-3 text-sm">Review previous creation before retrying</button>}
              <div className="flex items-center gap-2">
                <button
                  onClick={createProject}
                  disabled={!newTitle.trim() || !newGoal.trim() || working || uncertainCreate}
                  className="min-h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
                >
                  {working ? 'Creating…' : 'Create Project'}
                </button>
                <button onClick={resetForm} className="min-h-11 rounded-xl px-4 text-sm text-muted-foreground hover:bg-secondary transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Content */}
      {loading ? (
        <div role="status" aria-live="polite" className="grid gap-4 sm:grid-cols-2">
          <span className="sr-only">Loading your projects…</span>
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-36 rounded-xl bg-secondary/30 animate-pulse" />
          ))}
        </div>
      ) : loadError && projects.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground" role="status">Projects could not be loaded. Use Retry loading above to try again.</div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-16 h-16 rounded-2xl bg-secondary/50 flex items-center justify-center mb-4">
            <FolderOpen size={22} className="text-muted-foreground/50" />
          </div>
          <p className="font-semibold text-sm text-foreground mb-1">
            {projects.length === 0
              ? filterStatus === 'all' ? 'No projects yet' : `No ${filterStatus} projects`
              : 'No projects match these filters'}
          </p>
          <p className="text-xs text-muted-foreground mt-1 max-w-xs leading-relaxed">
            {projects.length === 0
              ? filterStatus === 'all'
                ? 'Create a project to organize your research. When EYRA is available, you can request research guidance and review its suggestions.'
                : 'Try a different filter or create a new project.'
              : hasMoreProjects
                ? 'Load older projects to include them in search and filters.'
                : 'Try a different search or filter.'
            }
          </p>
          {projects.length === 0 && filterStatus === 'all' && !searchTerm.trim() && (
            <button onClick={() => setShowNew(true)} className="mt-5 px-5 py-2.5 rounded-xl eyra-gradient text-white text-sm font-semibold">
              Create your first project
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {filtered.map(p => {
            const sc = STATUS_CONFIG[p.status || 'planning'] || STATUS_CONFIG.planning;
            const hasAnalysis = !!p.eyra_analysis;
            return (
              <motion.div key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="premium-project-card group relative">
                <Link to={`/projects/${p.id}`} className="premium-project-card-main block p-6 rounded-2xl border border-border bg-card hover:border-primary/25 card-glow transition-all">
                  <div className="flex items-center justify-between mb-3">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${sc.color}`}>{sc.label}</span>
                    <div className="flex items-center gap-2">
                      {hasAnalysis && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium flex items-center gap-1">
                          <Sparkles size={8} /> EYRA
                        </span>
                      )}
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Clock size={9} /> {moment(p.updated_date).fromNow()}
                      </span>
                    </div>
                  </div>
                  <div className="premium-project-mark"><FolderOpen size={22} aria-hidden="true" /></div>
                  <h4 className="premium-project-title font-semibold text-sm text-foreground mb-1.5">{p.title}</h4>
                  <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed mb-4">{p.goal}</p>
                  <div className="flex items-center justify-between pt-3 border-t border-border/50">
                    {!hasAnalysis ? (
                      <span className="text-[10px] text-primary font-medium flex items-center gap-1">
                        <Sparkles size={9} /> Run EYRA analysis
                      </span>
                    ) : (
                      <span className="text-[10px] text-muted-foreground">Intelligence ready</span>
                    )}
                    <span className="text-[10px] text-primary flex items-center gap-1">
                      Open <ChevronRight size={10} />
                    </span>
                  </div>
                </Link>
                <div className="premium-project-card-actions flex items-center gap-2 border-t border-border/60 px-5 pb-4 pt-3">
                <Link to={'/research-journey?project_id=' + encodeURIComponent(p.id)}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">
                  Research journey
                </Link>
                <Link
                  to={'/projects/' + p.id + '/decisions'}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/30 hover:text-primary"
                >
                  <Scale size={13} /> Decision workspace
                </Link>
                <button
                  onClick={(e) => deleteProject(p.id, e)}
                  disabled={working}
                  aria-label={`Delete ${p.title}`}
                  className="premium-project-remove grid min-h-11 min-w-11 place-items-center rounded-lg hover:bg-destructive/10 transition-all"
                >
                  <Trash2 size={16} className="text-destructive" />
                </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {hasMoreProjects && !loading && (
        <div className="mt-6 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={loadOlderProjects}
            disabled={loadingMore}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition hover:border-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingMore ? 'Loading older projects…' : 'Load older projects'}
          </button>
          {loadError && <p role="status" className="text-xs text-muted-foreground">Your loaded projects are still available. Retry to continue browsing.</p>}
        </div>
      )}

      {/* EYRA guidance for new users */}
      {!loading && projects.length > 0 && projects.length < 3 && (
        <div className="mt-8 p-5 rounded-2xl border border-border bg-card">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg overflow-hidden bg-white flex-shrink-0">
              <EyraOrb className="w-full h-full" decorative={false} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground mb-1">EYRA tip</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Open your project and run <span className="text-primary font-medium">EYRA Analysis</span> to get research gaps, collaborator recommendations, funding keywords, and a strategic roadmap.
              </p>
              {projects[0] && (
                <Link to={`/projects/${projects[0].id}`}
                  className="inline-flex items-center gap-1 mt-2 text-xs text-primary font-medium hover:underline">
                  <span className="min-w-0 [overflow-wrap:anywhere]">Go to {projects[0].title}</span> <ArrowRight size={11} className="shrink-0" />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
