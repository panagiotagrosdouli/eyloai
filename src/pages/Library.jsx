import { fundingDeadlineLabel } from '@/lib/funding-deadline.mjs';
import { ResearcherAvatar } from '@/components/discovery/ResearchPhotos';
import '@/components/layout/premium-research-surfaces.css';
import SourceRecordDetails from '@/components/discovery/SourceRecordDetails';
import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import {
  FileText, Users, Award, Trash2, Search,
  BookOpen, Download
} from 'lucide-react';
import EyraResearchCompanion from '@/components/eyra/EyraResearchCompanion';
import PaperSummary from '@/components/eyra/PaperSummary';
import PaperTags, { paperTags } from '@/components/library/PaperTags';
import ReferenceImport from '@/components/library/ReferenceImport';
import ConnectedPapers from '@/components/library/ConnectedPapers';
import CitationVerification from '@/components/library/CitationVerification';
import { citationVerificationScopeKey } from '@/lib/citation-verification-scope.mjs';
import ReferenceImportPreview from '@/components/library/ReferenceImportPreview.jsx';
import { toBibTeX, toRIS } from '@/utils/citation-export';
import { motion } from 'framer-motion';
import { useToast } from '@/components/ui/use-toast';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { loadLibraryCollectionPage, loadLibraryView } from '@/lib/library-view.mjs';
import { isSafeLiteratureSourceUrl } from '@/lib/literature-review-protocol.mjs';
import { useWorkspaceSyncRefresh } from '@/lib/use-workspace-sync-refresh';
import SearchAllLink from '@/components/search/SearchAllLink';

function downloadReferences(content, filename, mimeType) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function ProjectLinkControl({ item, projects, projectsLoaded, onLink, label }) {
  if (!projectsLoaded) return <p className="mt-3 text-sm text-muted-foreground">Project links are unavailable.</p>;
  if (!projects.length) {
    return <Link to="/projects" className="mt-3 inline-flex min-h-10 items-center text-sm text-primary hover:underline">Create a project to link this {label}</Link>;
  }
  return (
    <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <span>Project</span>
      <select value={item.project_id || ''} onChange={event => onLink(item, event.target.value)} aria-label={`Link ${label} to a project`}
        className="min-h-11 w-full min-w-0 max-w-xs rounded-lg border border-border bg-secondary px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40">
        <option value="">No project</option>
        {item.project_id && !projects.some(project => project.id === item.project_id) && <option value={item.project_id} disabled>Current linked project (not loaded)</option>}
        {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
      </select>
      {item.project_id && <Link to={`/projects/${item.project_id}`} className="inline-flex min-h-10 items-center text-primary hover:underline">Open project</Link>}
    </label>
  );
}

const TABS = [
  { key: 'papers', label: 'Papers', icon: FileText },
  { key: 'researchers', label: 'Researchers', icon: Users },
  { key: 'opportunities', label: 'Opportunities', icon: Award },
];
const COLLECTION_STATE = {
  papers: { entity: 'SavedPaper', label: 'papers' },
  researchers: { entity: 'SavedResearcher', label: 'researchers' },
  opportunities: { entity: 'SavedOpportunity', label: 'opportunities' },
};

export default function Library() {
  const { user } = useAuth();
  const [selectedTab, setTab] = useState('papers');
  const [papers, setPapers] = useState([]);
  const [researchers, setResearchers] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [projects, setProjects] = useState([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [fetching, setLoading] = useState(true);
  const [loadedScope, setLoadedScope] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [scopeProject, setScopeProject] = useState(null);
  const [visibleCount, setVisibleCount] = useState(50);
  const [searchTerm, setSearchTerm] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [loadNotice, setLoadNotice] = useState('');
  const [failedCollections, setFailedCollections] = useState([]);
  const [hasMore, setHasMore] = useState({ papers: false, researchers: false, opportunities: false });
  const [pageOffsets, setPageOffsets] = useState({ papers: 0, researchers: 0, opportunities: 0 });
  const [loadingMore, setLoadingMore] = useState({});
  const [pageErrors, setPageErrors] = useState({});
  const [searchParams, setSearchParams] = useSearchParams();
  const projectId = searchParams.get('project_id') || '';
  const focusedPaperId = searchParams.get('focus') || '';
  const tab = focusedPaperId ? 'papers' : selectedTab;
  const scopeKey = JSON.stringify([user?.id, projectId, focusedPaperId]);
  const requestGenerationRef = useRef(0);
  const loading = fetching || loadedScope !== scopeKey;
  const { toast } = useToast();

  useWorkspaceSyncRefresh(user?.id, ['saved_papers', 'saved_researchers', 'saved_opportunities', 'projects'], () => {
    requestGenerationRef.current += 1;
    setLoadedScope('');
    setAttempt(value => value + 1);
  });

  const loadAll = () => setAttempt(value => value + 1);
  const loadMore = async collection => {
    const config = COLLECTION_STATE[collection];
    if (!config || !user?.id || !hasMore[collection] || loadingMore[collection]) return;
    const requestGeneration = requestGenerationRef.current;
    setLoadingMore(previous => ({ ...previous, [collection]: true }));
    setPageErrors(previous => ({ ...previous, [collection]: '' }));
    try {
      const page = await loadLibraryCollectionPage({
        entities: base44.entities,
        ownerId: user.id,
        projectId,
        collection,
        offset: pageOffsets[collection],
      });
      if (requestGenerationRef.current !== requestGeneration) return;
      const mergePage = setter => setter(previous => {
        const known = new Set(previous.map(item => String(item.id)));
        return [...previous, ...page.items.filter(item => !known.has(String(item.id)))];
      });
      if (collection === 'papers') mergePage(setPapers);
      else if (collection === 'researchers') mergePage(setResearchers);
      else mergePage(setOpportunities);
      setHasMore(previous => ({
        papers: collection === 'papers' ? page.hasMore : previous.papers,
        researchers: collection === 'researchers' ? page.hasMore : previous.researchers,
        opportunities: collection === 'opportunities' ? page.hasMore : previous.opportunities,
      }));
      setPageOffsets(previous => ({
        papers: collection === 'papers' ? previous.papers + page.items.length : previous.papers,
        researchers: collection === 'researchers' ? previous.researchers + page.items.length : previous.researchers,
        opportunities: collection === 'opportunities' ? previous.opportunities + page.items.length : previous.opportunities,
      }));
      setVisibleCount(count => count + page.items.length);
    } catch {
      if (requestGenerationRef.current === requestGeneration) {
        setPageErrors(previous => ({ ...previous, [collection]: `Older ${config.label} could not be loaded. Your current Library items remain available.` }));
      }
    } finally {
      if (requestGenerationRef.current === requestGeneration) {
        setLoadingMore(previous => ({ ...previous, [collection]: false }));
      }
    }
  };
  useEffect(() => {
    let active = true;
    const generation = ++requestGenerationRef.current;
    const scope = JSON.stringify([user?.id, projectId, focusedPaperId]);
    setLoading(true);
    setLoadNotice('');
    setFailedCollections([]);
    setProjectsLoaded(false);
    setScopeProject(null);
    setHasMore({ papers: false, researchers: false, opportunities: false });
    setPageOffsets({ papers: 0, researchers: 0, opportunities: 0 });
    setLoadingMore({});
    setPageErrors({});
    setPapers([]); setResearchers([]); setOpportunities([]);
    loadLibraryView({ entities: base44.entities, ownerId: user?.id, projectId, paperId: focusedPaperId }).then(view => {
      if (!active || requestGenerationRef.current !== generation) return;
      setPapers(view.papers); setResearchers(view.researchers); setOpportunities(view.opportunities);
      setProjects(view.projects); setProjectsLoaded(view.projectsLoaded); setScopeProject(view.project);
      setHasMore({
        papers: Boolean(view.hasMore?.papers),
        researchers: Boolean(view.hasMore?.researchers),
        opportunities: Boolean(view.hasMore?.opportunities),
      });
      setPageOffsets({
        papers: view.nextOffsets?.papers ?? view.papers.length,
        researchers: view.nextOffsets?.researchers ?? view.researchers.length,
        opportunities: view.nextOffsets?.opportunities ?? view.opportunities.length,
      });
      setFailedCollections(view.failedCollections); setLoadNotice(view.notice);
    }).catch(() => {
      if (!active || requestGenerationRef.current !== generation) return;
      setProjects([]);
      setFailedCollections(['papers', 'researchers', 'opportunities']);
      setLoadNotice('The requested private Library view could not be loaded. Check access and retry, or explicitly open your entire Library.');
    }).finally(() => {
      if (active && requestGenerationRef.current === generation) { setLoadedScope(scope); setLoading(false); }
    });
    return () => {
      active = false;
      if (requestGenerationRef.current === generation) requestGenerationRef.current += 1;
    };
  }, [user?.id, projectId, focusedPaperId, attempt]);
  useEffect(() => {
    setSearchTerm(focusedPaperId ? '' : searchParams.get('q') || '');
    const requestedTab = searchParams.get('tab');
    if (searchParams.get('focus')) setTab('papers');
    else if (TABS.some(candidate => candidate.key === requestedTab)) setTab(requestedTab);
  }, [searchParams, focusedPaperId]);
  useEffect(() => { setVisibleCount(50); }, [scopeKey, searchTerm, tab]);

  const linkToProject = async (entityName, item, projectId, _setItems, label) => {
    const owner = user?.id;
    const generation = requestGenerationRef.current;
    if (!owner || loading) return;
    const project = projects.find(candidate => candidate.id === projectId);
    if (projectId && !project) return;
    try {
      const updated = await base44.entities[entityName].update(item.id, {
        project_id: projectId || null,
        project_title: project?.title || '',
      }, owner);
      if (requestGenerationRef.current !== generation) return;
      if (updated?.id !== item.id || (updated.project_id || null) !== (projectId || null)) throw new Error('Project link was not confirmed.');
      loadAll();
      toast({ title: project ? `Added to ${project.title}` : 'Removed from project' });
    } catch (error) {
      if (requestGenerationRef.current !== generation) return;
      toast({ title: `Could not link ${label}`, description: error?.message || 'Please try again.', variant: 'destructive' });
    }
  };

  const deletePaper = async (id) => {
    const owner = user?.id;
    const generation = requestGenerationRef.current;
    if (!owner || loading) return;
    try {
      await base44.entities.SavedPaper.delete(id, owner);
      if (requestGenerationRef.current !== generation) return;
      loadAll();
      // Refresh pagination after removal rather than retaining a shifted offset.
      setPapers(prev => prev.filter(p => p.id !== id));
      toast({ title: 'Paper removed' });
    } catch (error) {
      if (requestGenerationRef.current !== generation) return;
      toast({ title: 'Could not remove paper', description: error?.message || 'Please try again.', variant: 'destructive' });
    }
  };
  const deleteResearcher = async (id) => {
    const owner = user?.id;
    const generation = requestGenerationRef.current;
    if (!owner || loading) return;
    try {
      await base44.entities.SavedResearcher.delete(id, owner);
      if (requestGenerationRef.current !== generation) return;
      loadAll();
      // Refresh pagination after removal rather than retaining a shifted offset.
      setResearchers(prev => prev.filter(r => r.id !== id));
      toast({ title: 'Researcher removed' });
    } catch (error) {
      if (requestGenerationRef.current !== generation) return;
      toast({ title: 'Could not remove researcher', description: error?.message || 'Please try again.', variant: 'destructive' });
    }
  };
  const deleteOpportunity = async (id) => {
    const owner = user?.id;
    const generation = requestGenerationRef.current;
    if (!owner || loading) return;
    try {
      await base44.entities.SavedOpportunity.delete(id, owner);
      if (requestGenerationRef.current !== generation) return;
      loadAll();
      // Refresh pagination after removal rather than retaining a shifted offset.
      setOpportunities(prev => prev.filter(o => o.id !== id));
      toast({ title: 'Opportunity removed' });
    } catch (error) {
      if (requestGenerationRef.current !== generation) return;
      toast({ title: 'Could not remove opportunity', description: error?.message || 'Please try again.', variant: 'destructive' });
    }
  };

  const withinProject = items => projectId ? items.filter(item => item.project_id === projectId) : items;
  const filter = (items, fields) => {
    const scoped = withinProject(items);
    if (!searchTerm.trim()) return scoped;
    const q = searchTerm.toLowerCase();
    return scoped.filter(item => fields.some(f => String(item[f] || '').toLowerCase().includes(q)));
  };

  const filteredPapers = focusedPaperId
    ? withinProject(papers).filter(paper => String(paper.id) === focusedPaperId)
    : filter(papers, ['title', 'authors', 'source', 'tags']).filter(paper => !tagFilter || paperTags(paper).includes(tagFilter));
  const allTags = [...new Set(withinProject(papers).flatMap(paperTags))].sort((a, b) => a.localeCompare(b));
  const filteredResearchers = filter(researchers, ['name', 'institution', 'research_areas']);
  const filteredOpportunities = filter(opportunities, ['title', 'description', 'type']);
  const allParams = new URLSearchParams(searchParams);
  allParams.delete('project_id'); allParams.delete('focus');
  if (focusedPaperId) { allParams.delete('q'); allParams.delete('tab'); }
  const allLibraryHref = '/library' + (allParams.size ? '?' + allParams.toString() : '');
  const exportPaperReferences = format => {
    if (loading || failedCollections.includes('papers') || !filteredPapers.length) return;
    const bib = format === 'bibtex';
    const content = bib ? toBibTeX(filteredPapers) : toRIS(filteredPapers);
    if (!content) return;
    downloadReferences(content, bib ? 'eylo-saved-papers.bib' : 'eylo-saved-papers.ris',
      bib ? 'application/x-bibtex;charset=utf-8' : 'application/x-research-info-systems;charset=utf-8');
    toast({ title: `${filteredPapers.length} saved paper citations exported`,
      description: `${hasMore.papers ? 'Exported from loaded records; load older papers before exporting the complete library. ' : ''}Verify titles, authors, DOI and publication notices before scholarly use.` });
  };

  const counts = { papers: withinProject(papers).length, researchers: withinProject(researchers).length, opportunities: withinProject(opportunities).length };
  const filteredCount = tab === 'papers' ? filteredPapers.length : tab === 'researchers' ? filteredResearchers.length : filteredOpportunities.length;
  const failedCollectionMessage = 'This collection could not be loaded. Use Retry loading above instead of assuming it is empty.';
  return (
    <div className="eylo-page premium-library-page">
      {/* Header */}
      <header className="premium-library-header mb-8 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">Research workspace</p>
        <h1 className="eylo-page-heading">Library</h1>
        <p className="mt-3 max-w-xl text-sm leading-7 text-muted-foreground">Everything you saved.</p>
        <SearchAllLink className="mt-3" />
      </header>

      <section aria-label="Library context" className="premium-library-context mb-6 rounded-2xl border border-border/70 bg-card/60 p-3 sm:flex sm:items-end sm:justify-between sm:gap-4">
        <label className="min-w-0 flex-1 text-sm font-medium">Filter Library by project
          <select aria-label="Filter Library by project" value={projectId} disabled={!projectsLoaded}
            onChange={event => setSearchParams(current => {
              const next = new URLSearchParams(current);
              if (event.target.value) next.set('project_id', event.target.value); else next.delete('project_id');
              next.delete('focus');
              if (!focusedPaperId && searchTerm) next.set('q', searchTerm); else next.delete('q');
              if (focusedPaperId) next.set('tab', 'papers');
              return next;
            })}
            className="mt-2 block min-h-11 w-full max-w-xl rounded-xl border border-border bg-background/70 px-3 text-sm">
            <option value="">All projects</option>
            {projectId && !projects.some(project => project.id === projectId) && <option value={projectId}>Selected project</option>}
            {projects.map(project => <option key={project.id} value={project.id}>{project.title || 'Untitled project'}</option>)}
          </select>
        </label>
        {(projectId || focusedPaperId) && <Link to={allLibraryHref} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-primary underline sm:mt-0">Show entire Library</Link>}
      </section>
      {scopeProject && <p role="status" className="mb-4 text-sm text-muted-foreground">Showing saved records linked to {scopeProject.title || 'this project'}. <Link to={'/literature-review?project_id=' + encodeURIComponent(scopeProject.id)} className="text-primary underline">Open review protocol</Link></p>}
      {focusedPaperId && <p role="status" className="mb-4 text-sm text-muted-foreground">Focused publication view. Cards and citation exports use this publication only. Open the entire Library to search or browse other saved records.</p>}

      {projects.length >= 1000 && !loading && <p role="status" className="mb-4 text-xs text-muted-foreground">The project picker includes up to 1,000 recent projects and the project opened by a direct link.</p>}

      {loadNotice && (
        <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
          <span>{loadNotice}</span>
          <button type="button" onClick={loadAll} disabled={loading}
            className="min-h-9 rounded-lg border border-amber-400/30 px-3 font-semibold transition hover:bg-amber-400/10 disabled:cursor-not-allowed disabled:opacity-50">
            {loading ? 'Retrying…' : 'Retry loading'}
          </button>
        </div>
      )}

      {/* Counts describe loaded records, not an unmeasured library total. */}
      {!focusedPaperId && <><p className="mb-2 text-xs text-muted-foreground">Loaded records in this view</p>
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          { key: 'papers', label: 'Saved Papers', value: counts.papers, icon: FileText, color: 'text-primary bg-primary/10' },
          { key: 'researchers', label: 'Researchers', value: counts.researchers, icon: Users, color: 'text-accent bg-accent/10' },
          { key: 'opportunities', label: 'Opportunities', value: counts.opportunities, icon: Award, color: 'text-chart-3 bg-chart-3/10' },
        ].map(s => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="premium-library-metric p-4 rounded-xl border border-border bg-card text-center">
              <div className={`w-8 h-8 rounded-lg ${s.color} flex items-center justify-center mx-auto mb-2`}>
                <Icon size={14} />
              </div>
              <div className="font-bold text-xl font-heading">{loading || failedCollections.includes(s.key) ? '—' : `${s.value}${hasMore[s.key] ? '+' : ''}`}</div>
              <div className="text-xs text-muted-foreground">{s.label}</div>
            </div>
          );
        })}
      </div></>}

      {/* Search */}
      {!focusedPaperId && <>
      <div className="premium-library-controls mb-6 rounded-2xl border border-border/70 bg-card/60 p-2.5 sm:p-3"><div className="relative max-w-xl">
        <label htmlFor="library-search" className="sr-only">Search saved library items</label>
        <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-[1.375rem] -translate-y-1/2 text-muted-foreground" />
        <input
          id="library-search"
          type="search"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          placeholder="Search your library..."
          className="min-h-11 w-full pl-10 pr-4 rounded-xl border border-border bg-background/70 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-primary/40 transition-all"
        />
        {!loading && hasMore[tab] && <p role="status" className="mt-2 text-xs text-muted-foreground">Search covers the loaded {tab}. Load older records to include them in search results.</p>}
      </div>

      {/* Tabs */}
      <div role="group" aria-label="Library collections" className="premium-tabstrip mt-2 flex max-w-full items-center gap-1 overflow-x-auto border-t border-border/60 pt-2">
        {TABS.map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              aria-pressed={tab === t.key}
              className={`flex min-h-11 shrink-0 items-center gap-2 px-4 py-2.5 text-sm font-medium transition-all border-b-2 -mb-px ${
                tab === t.key
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon size={13} aria-hidden="true" />
              {t.label}
              <span className="text-xs opacity-50">{loading || failedCollections.includes(t.key) ? '—' : `${counts[t.key]}${hasMore[t.key] ? '+' : ''}`}</span>
            </button>
          );
        })}
      </div>
      </div></>}

      {loading ? (
        <div role="status" aria-live="polite" className="flex items-center justify-center gap-3 py-20 text-sm text-muted-foreground">
          <div aria-hidden="true" className="h-6 w-6 animate-spin motion-reduce:animate-none rounded-full border-2 border-border border-t-primary" /> Loading your saved library…
        </div>
      ) : (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Papers */}
          {tab === 'papers' && (
            <div className="space-y-3">
              {user?.id && !projectId && !focusedPaperId && <ReferenceImport key={`import-${scopeKey}`} ownerId={user.id} onSaved={loadAll} />}
              {!focusedPaperId && allTags.length > 0 && <label className="flex flex-wrap items-center gap-2 text-sm font-medium">Tag
                <select aria-label="Filter by tag" value={allTags.includes(tagFilter) ? tagFilter : ''} onChange={event => setTagFilter(event.target.value)} className="min-h-11 rounded-lg border border-border bg-background px-3 text-sm text-foreground"><option value="">All tags</option>{allTags.map(tag => <option key={tag}>{tag}</option>)}</select></label>}
              {user?.id && !projectId && !focusedPaperId && <details className="text-sm"><summary className="min-h-11 cursor-pointer py-3 text-muted-foreground">Check a reference in public indexes without saving it</summary><ReferenceImportPreview key={scopeKey} /></details>}
              {!failedCollections.includes('papers') && filteredPapers.length > 0 && (
                <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3" aria-label="Export saved publications">
                  <p className="text-xs leading-5 text-muted-foreground">
                    Export the {filteredPapers.length} currently filtered saved publication{filteredPapers.length === 1 ? '' : 's'}.
                    Metadata are not automatically Crossref-verified; only loaded records are included.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => exportPaperReferences('bibtex')}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-secondary">
                      <Download size={14} aria-hidden="true" /> Export BibTeX
                    </button>
                    <button type="button" onClick={() => exportPaperReferences('ris')}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-secondary">
                      <Download size={14} aria-hidden="true" /> Export RIS
                    </button>
                  </div>
                </section>
              )}
              {failedCollections.includes('papers')
                ? <p role="alert" className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">{failedCollectionMessage}</p>
                : filteredPapers.length === 0
                ? <EmptyState icon={FileText} label={searchTerm.trim() ? 'No matching papers' : projectId ? 'No papers linked to this project' : 'No saved papers yet'} sub={searchTerm.trim() ? 'Try another search term or clear the search.' : 'Start by exploring trusted sources and save useful results here.'} href="/search" action="Find publications" onClear={searchTerm.trim() ? () => setSearchTerm('') : undefined} />
                : filteredPapers.slice(0, visibleCount).map(p => (
                  <div key={p.id} className="premium-publication-card p-5 rounded-xl border border-border bg-card hover:border-primary/30 card-glow transition-all group">
                    <div className="premium-publication-layout flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="mb-1.5 flex flex-wrap items-center gap-2">
                          {p.source && <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">{p.source}</span>}
                          {p.year && <span className="text-xs text-muted-foreground">{p.year}</span>}
                          {p.open_access && <span className="text-xs text-emerald-800 dark:text-emerald-300">Open access</span>}
                        </div>
                        <h4 className="premium-publication-title font-semibold text-sm text-foreground">{p.title}</h4>
                        {p.authors && <p className="text-xs text-muted-foreground mt-1">{p.authors}</p>}
                        {p.doi && <p className="mt-1 break-all text-xs text-muted-foreground">DOI: {p.doi}</p>}
                        {p.identity_warning && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">Bibliographic identity is incomplete. Check the original source before treating this as a verified publication.</p>}
                        <CitationVerification key={citationVerificationScopeKey(user?.id, p)} paper={p} />
                        <PaperTags paper={p} ownerId={user?.id} onChange={(id, tags) => setPapers(previous => previous.map(item => item.id === id ? { ...item, tags } : item))} />
                        <ConnectedPapers paper={p} />
                        {(p.is_retracted === true || p.publication_status === 'retracted') && <p className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">Retracted publication — do not rely on its findings as valid evidence. Consult the original source for the retraction notice.</p>}
                        {(p.year_conflict === true || p.publication_date_conflict === true) && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Publication dates differ across scholarly sources. Verify the original records before citing.</p>}
                        {p.summary && <p className="text-xs text-muted-foreground/70 mt-1.5 line-clamp-2">{p.summary}</p>}
                        <EyraResearchCompanion paper={p} />
                        <PaperSummary paper={p} projectId={p.project_id || ''} />
                        <ProjectLinkControl item={p} projects={projects} projectsLoaded={projectsLoaded} label="paper" onLink={(item, projectId) => linkToProject('SavedPaper', item, projectId, setPapers, 'paper')} />
                      </div>
                      <div className="flex gap-1 flex-shrink-0">
                        {isSafeLiteratureSourceUrl(p.url) && <SourceRecordDetails record={p} label="View publication details" sourceLabel={`Open source for ${p.title}`} />}
                        <button onClick={() => deletePaper(p.id)} aria-label={`Remove ${p.title} from library`} className="grid min-h-11 min-w-11 place-items-center rounded-lg hover:bg-destructive/10 transition-colors">
                          <Trash2 size={13} className="text-destructive/60" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              }
            </div>
          )}

          {/* Researchers */}
          {tab === 'researchers' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {failedCollections.includes('researchers')
                ? <p role="alert" className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">{failedCollectionMessage}</p>
                : filteredResearchers.length === 0
                ? <EmptyState icon={Users} label={searchTerm.trim() ? 'No matching researchers' : projectId ? 'No researchers linked to this project' : 'No saved researchers yet'} sub={searchTerm.trim() ? 'Try another search term or clear the search.' : 'Start by exploring trusted sources and save useful results here.'} href="/researchers" action="Find researchers" onClear={searchTerm.trim() ? () => setSearchTerm('') : undefined} />
                : filteredResearchers.slice(0, visibleCount).map(r => (
                  <div key={r.id} className="p-5 rounded-xl border border-border bg-card hover:border-primary/30 card-glow transition-all group">
                    <div className="flex items-start justify-between gap-3">
                      <ResearcherAvatar person={r} />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-sm text-foreground">{r.name}</h4>
                        <p className="text-xs text-muted-foreground mt-0.5">{r.institution}</p>
                        {r.research_areas && <p className="text-xs text-muted-foreground/70 mt-1.5 line-clamp-2">{r.research_areas}</p>}
                        <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
                          <span><BookOpen size={11} className="inline mr-1" />{Number.isFinite(r.works_count) ? `${r.works_count.toLocaleString()} works` : 'Works not reported'}</span>
                          <span>{Number.isFinite(r.citation_count) ? `${r.citation_count.toLocaleString()} citations` : 'Citations not reported'}</span>
                        </div>
                        <ProjectLinkControl item={r} projects={projects} projectsLoaded={projectsLoaded} label="researcher" onLink={(item, projectId) => linkToProject('SavedResearcher', item, projectId, setResearchers, 'researcher')} />
                      </div>
                      <div className="flex flex-col gap-1 flex-shrink-0">
                        {isSafeLiteratureSourceUrl(r.profile_url) && <SourceRecordDetails record={r} label="View researcher profile" sourceLabel={`Open researcher profile for ${r.name}`} />}
                        <button onClick={() => deleteResearcher(r.id)} aria-label={`Remove ${r.name} from library`} className="grid min-h-11 min-w-11 place-items-center rounded-lg hover:bg-destructive/10 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                          <Trash2 size={13} className="text-destructive/60" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              }
            </div>
          )}

          {/* Opportunities */}
          {tab === 'opportunities' && (
            <div className="space-y-3">
              {failedCollections.includes('opportunities')
                ? <p role="alert" className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">{failedCollectionMessage}</p>
                : filteredOpportunities.length === 0
                ? <EmptyState icon={Award} label={searchTerm.trim() ? 'No matching opportunities' : projectId ? 'No opportunities linked to this project' : 'No saved opportunities yet'} sub={searchTerm.trim() ? 'Try another search term or clear the search.' : 'Start by exploring trusted sources and save useful results here.'} href="/opportunities" action="Find funding" onClear={searchTerm.trim() ? () => setSearchTerm('') : undefined} />
                : filteredOpportunities.slice(0, visibleCount).map(o => (
                  <div key={o.id} className="p-5 rounded-xl border border-border bg-card hover:border-primary/30 card-glow transition-all group">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0 [overflow-wrap:anywhere]">
                        {o.type && <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-secondary text-muted-foreground mb-2 inline-block">{o.type}</span>}
                        <h4 className="font-semibold text-sm text-foreground">{o.title}</h4>
                        {o.agency && <p className="text-sm text-muted-foreground mt-1">{o.agency}</p>}
                        {o.description && <p className="text-xs text-muted-foreground mt-1">{o.description}</p>}
                        {o.deadline && <p className="text-sm text-foreground mt-2">Deadline: {fundingDeadlineLabel(o.deadline)}</p>}
                        {o.amount && <p className="text-sm text-muted-foreground mt-1">{o.amount}</p>}
                        {o.eligibility && <p className="text-sm text-muted-foreground mt-1">Eligibility: {o.eligibility}</p>}
                        <p className="mt-2 text-xs text-muted-foreground">Verify eligibility and program terms at the official source.</p>
                        {isSafeLiteratureSourceUrl(o.url) && <SourceRecordDetails record={o} label="View opportunity details" />}
                        <ProjectLinkControl item={o} projects={projects} projectsLoaded={projectsLoaded} label="opportunity" onLink={(item, projectId) => linkToProject('SavedOpportunity', item, projectId, setOpportunities, 'opportunity')} />
                      </div>
                      <button onClick={() => deleteOpportunity(o.id)} aria-label={`Remove ${o.title} from library`} className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg hover:bg-destructive/10 transition-colors">
                        <Trash2 size={13} className="text-destructive/60" />
                      </button>
                    </div>
                  </div>
                ))
              }
            </div>
          )}
        </motion.div>
      )}
      {!loading && !failedCollections.includes(tab) && (filteredCount > 0 || hasMore[tab] || pageErrors[tab]) && <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        {filteredCount > 0 && <p role="status" className="text-xs text-muted-foreground">Showing {Math.min(visibleCount, filteredCount)} of {filteredCount} loaded {tab}{hasMore[tab] ? ' so far' : ''}.</p>}
        <div className="flex flex-wrap gap-2">
          {filteredCount > visibleCount && <button type="button" onClick={() => setVisibleCount(count => count + 50)} className="min-h-11 rounded-lg border border-border px-4 text-sm font-semibold">Show more records</button>}
          {hasMore[tab] && !focusedPaperId && <button type="button" onClick={() => loadMore(tab)} disabled={loadingMore[tab]} className="min-h-11 rounded-lg border border-border px-4 text-sm font-semibold disabled:opacity-60">{loadingMore[tab] ? 'Loading older records…' : `Load older ${tab}`}</button>}
        </div>
        {pageErrors[tab] && <div role="alert" className="flex w-full flex-wrap items-center justify-between gap-2 text-sm text-destructive"><span>{pageErrors[tab]}</span><button type="button" onClick={() => loadMore(tab)} disabled={loadingMore[tab]} className="min-h-10 rounded-lg border border-destructive/40 px-3 font-semibold disabled:opacity-60">Retry</button></div>}
      </div>}
    </div>
  );
}

function EmptyState({ icon: Icon, label, sub, href, action, onClear }) {
  return (
    <div className="col-span-full flex flex-col items-center justify-center py-16 text-center">
      <div className="w-12 h-12 rounded-xl bg-secondary flex items-center justify-center mb-4">
        <Icon size={20} className="text-muted-foreground" />
      </div>
      <p className="font-medium text-sm text-foreground">{label}</p>
      <p className="mt-1 max-w-sm text-sm leading-6 text-muted-foreground">{sub}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        {onClear ? <button type="button" onClick={onClear} className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground">Clear search</button> : null}
        <Link to={href} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">{action}</Link>
      </div>
    </div>
  );
}
