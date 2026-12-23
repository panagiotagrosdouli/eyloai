import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, BookOpen, BriefcaseBusiness, FlaskConical, FolderKanban, GraduationCap, Handshake, Search, Shapes, Star, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { projectDestination } from "@/lib/product-destinations.mjs";
import { CATEGORIES, DIRECTORY, directoryGroupOrder, normalizeNavigationText, rankDirectoryTools, resolveDirectoryTool, toolHref } from "@/lib/product-directory.mjs";
import { EMPTY_DIRECTORY_STATE, readDirectoryState, recordRecentTool, recommendRelatedTools, toggleFavoriteTool, writeDirectoryState } from "@/lib/product-directory-state.mjs";
import PersonalTools from "@/components/products/PersonalTools";
import {
  workspaceInput as input,
  workspaceButton as button,
} from "@/components/projects/ProjectDocumentWorkspace";
export default function ProductTools() {
  const { tool } = useParams();
  const { user } = useAuth();
  if (!tool) return <ToolDirectory key={user?.id} />;
  const resolved = resolveDirectoryTool(tool);
  if (!resolved) return <main className="eylo-page"><h1>Unknown tool.</h1><Link to="/tools">Browse all tools</Link></main>;
  if (resolved.redirect) return <Navigate replace to={resolved.redirect} />;
  const config = resolved.item;
  return "kind" in config && (config.kind === "project" || config.kind === "personal-project") ? (
    <ProjectChooser key={tool} config={config} />
  ) : (
    <PersonalTools key={JSON.stringify([user?.id, tool])} tool={tool} />
  );
}

const CATEGORY_VISUALS = {
  Research: { Icon: BookOpen, tone: 'research' },
  Workspace: { Icon: FolderKanban, tone: 'workspace' },
  Learning: { Icon: GraduationCap, tone: 'learning' },
  Funding: { Icon: BriefcaseBusiness, tone: 'funding' },
  Collaboration: { Icon: Handshake, tone: 'collaboration' },
  'Specialized tools': { Icon: FlaskConical, tone: 'specialized' },
};
const CATEGORY_COPY = {
  Research: 'Discover evidence, explore research landscapes and develop your questions.',
  Workspace: 'Keep projects, records and the practical details of your work connected.',
  Learning: 'Build study plans, practice recall and continue learning at your own pace.',
  Funding: 'Explore opportunities and prepare the work that helps you pursue them.',
  Collaboration: 'Find colleagues, coordinate teams and move shared work forward.',
  'Specialized tools': 'Focused workflows for specific planning, analysis and review tasks.',
};

function ToolDirectory() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [interestProfile, setInterestProfile] = useState(null);
  useEffect(() => {
    let active = true;
    setInterestProfile(null);
    if (!user?.id) return;
    const owner = user.id;
    base44.auth.me().then(profile => {
      if (active && profile?.id === owner) setInterestProfile({ owner, interests: profile.research_interests });
    }).catch(() => { /* Keep the complete directory available. */ });
    return () => { active = false; };
  }, [user?.id]);
  const interestTools = useMemo(() => {
    if (interestProfile?.owner !== user?.id || typeof interestProfile?.interests !== 'string') return [];
    const words = normalizeNavigationText(interestProfile.interests).split(' ');
    const groups = [
      { pattern: /^(robot|engineer|mechanic|physics|math|comput|software|ρομποτ|μηχαν|φυσικ|μαθηματ|πληροφορ)/, slugs: ['data-lab','scenario-planner','research-landscape','projects'] },
      { pattern: /^(medic|clinic|biolog|neuro|health|chem|ιατρ|βιολογ|νευρο|χημ)/, slugs: ['literature-review','data-lab','research-gaps','research-discovery'] },
      { pattern: /^(law|legal|histor|philosoph|literatur|humanit|νομικ|ιστορ|φιλοσοφ|φιλολογ)/, slugs: ['research-discovery','literature-review','document-editor','knowledge-graph'] },
      { pattern: /^(econom|business|financ|management|οικονομ|διοικη)/, slugs: ['scenario-planner','data-lab','impact-review','projects'] },
    ];
    const slugs = [...new Set(groups.filter(group => words.some(word => group.pattern.test(word))).flatMap(group => group.slugs))];
    return slugs.map(slug => DIRECTORY.find(item => item.slug === slug)).filter(Boolean).slice(0, 8);
  }, [interestProfile, user?.id]);
  const searchInput = useRef(null);
  const [category, setCategory] = useState('All');
  const [storageFailed, setStorageFailed] = useState(false);
  const [preferences, setPreferences] = useState(EMPTY_DIRECTORY_STATE);
  const [preferenceOwner, setPreferenceOwner] = useState(null);
  useEffect(() => {
    if (!user?.id) {
      setPreferences(EMPTY_DIRECTORY_STATE);
      setPreferenceOwner(null);
      return;
    }
    setPreferences(readDirectoryState(user.id, DIRECTORY));
    setPreferenceOwner(user.id);
  }, [user?.id]);
  const ownPreferences = preferenceOwner === user?.id ? preferences : EMPTY_DIRECTORY_STATE;
  const savePreferences = next => {
    if (!user?.id) return;
    setPreferences(next);
    setPreferenceOwner(user.id);
    setStorageFailed(!writeDirectoryState(user.id, next, DIRECTORY));
  };
  const toggleFavorite = (event, item) => {
    event.preventDefault();
    event.stopPropagation();
    savePreferences(toggleFavoriteTool(ownPreferences, item.slug));
  };
  const openTool = item => savePreferences(recordRecentTool(ownPreferences, item.slug));
  const searchMatches = useMemo(() => rankDirectoryTools(DIRECTORY, query), [query]);
  const categoryCounts = useMemo(() => {
    const counts = new Map(CATEGORIES.map(name => [name, 0]));
    counts.set('All', searchMatches.length);
    for (const item of searchMatches) counts.set(item.category, (counts.get(item.category) || 0) + 1);
    return counts;
  }, [searchMatches]);
  const matches = useMemo(() => searchMatches.filter(item =>
    category === 'All' || item.category === category
  ), [searchMatches, category]);
  const groupedMatches = useMemo(() => directoryGroupOrder(matches, query).map(name => ({
    name,
    ...CATEGORY_VISUALS[name],
    description: CATEGORY_COPY[name],
    items: matches.filter(item => item.category === name),
  })).filter(group => group.items.length), [matches, query]);
  const favoriteItems = ownPreferences.favorites.map(slug => DIRECTORY.find(item => item.slug === slug)).filter(Boolean);
  const recentItems = ownPreferences.recent.map(slug => DIRECTORY.find(item => item.slug === slug)).filter(Boolean);
  const relatedItems = recommendRelatedTools(DIRECTORY, ownPreferences, 4);
  const showPersonalSections = !query.trim() && category === 'All';

  return (
    <div className="eylo-page eylo-tools-page premium-tool-directory-page mx-auto max-w-[1440px]">
      <div className="eylo-tools-hero mb-2 relative overflow-hidden rounded-[28px] border border-border/80 bg-gradient-to-br from-card via-card to-primary/5 px-5 py-6 shadow-sm sm:px-8 sm:py-8">
        <p className="eylo-tools-eyebrow mb-4 inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-primary"><Shapes size={13} aria-hidden="true" /> Tool directory</p>
        <h1 className="eylo-page-heading">What would you like to do?</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-7 text-muted-foreground">Explore {DIRECTORY.length} tools.</p>
      </div>
      <section aria-label="Browse EYLO tools" className="eylo-tools-browser mt-6">
      <div className="eylo-tools-search-wrap">
        <label htmlFor="tool-directory-search" className="mb-3 block text-sm font-semibold text-foreground">Find a tool or task</label>
        <div className="eylo-tools-search relative">
          <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input ref={searchInput} id="tool-directory-search" type="search" value={query} onChange={event => setQuery(event.target.value)}
            placeholder="Try literature review, funding, βιβλιογραφία…" className="min-h-12 w-full rounded-2xl border border-border bg-card pl-12 pr-14 text-base text-foreground shadow-sm placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/10 [&::-webkit-search-cancel-button]:hidden" />
          {query && <button type="button" aria-label="Clear tool search" onClick={() => { setQuery(''); searchInput.current?.focus(); }} className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-muted-foreground hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><X size={18} aria-hidden="true" /></button>}
        </div>
      </div>
      <div role="group" aria-label="Tool category" className="eylo-tools-categories mt-3 flex flex-wrap gap-2">
        {CATEGORIES.map(name => <button key={name} type="button" onClick={() => setCategory(name)} aria-pressed={category === name}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:px-4 ${category === name ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-secondary'}`}>{name}<span className="rounded-full bg-current/10 px-1.5 text-xs tabular-nums">{categoryCounts.get(name) || 0}</span></button>)}
      </div>
      {storageFailed && <p role="status">This device could not save your tool preferences. Changes may be lost when you leave.</p>}
      {showPersonalSections && <div className="mt-8 space-y-8">
        {interestTools.length > 0 && <section aria-labelledby="interest-tools-heading">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3"><div><h2 id="interest-tools-heading" className="text-lg font-semibold">Suggested for your interests</h2><p className="mt-1 text-xs text-muted-foreground">Based on your profile fields. These are existing general-purpose tools, not discipline-specific simulation engines.</p></div><Link to="/profile" className="text-sm font-medium text-primary">Edit interests</Link></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{interestTools.map(item => <ToolCard key={`interest:${item.slug}`} item={item} onOpen={openTool} favorite={ownPreferences.favorites.includes(item.slug)} onFavorite={toggleFavorite} />)}</div>
        </section>}
        {recentItems.length > 0 && <section aria-labelledby="recent-tools-heading">
          <div className="mb-3 flex items-baseline justify-between gap-3"><h2 id="recent-tools-heading" className="text-lg font-semibold">Recently opened</h2><p className="text-xs text-muted-foreground">Opened from this directory</p></div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{recentItems.slice(0, 4).map(item => <ToolCard key={`recent:${item.slug}`} item={item} onOpen={openTool} favorite={ownPreferences.favorites.includes(item.slug)} onFavorite={toggleFavorite} />)}</div>
        </section>}
        {favoriteItems.length > 0 && <section aria-labelledby="favorite-tools-heading">
          <div className="mb-3 flex items-baseline justify-between gap-3"><h2 id="favorite-tools-heading" className="text-lg font-semibold">Favorites</h2><p className="text-xs text-muted-foreground">Favorites for this account</p></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{favoriteItems.map(item => <ToolCard key={`favorite:${item.slug}`} item={item} onOpen={openTool} favorite onFavorite={toggleFavorite} />)}</div>
        </section>}
        {relatedItems.length > 0 && <section aria-labelledby="related-tools-heading" className="rounded-2xl border border-primary/15 bg-primary/[0.03] p-4">
          <div className="mb-3"><h2 id="related-tools-heading" className="text-lg font-semibold">More in {recentItems[0]?.category || favoriteItems[0]?.category}</h2><p className="mt-1 text-xs text-muted-foreground">Based on your recent or favorite tools.</p></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{relatedItems.map(item => <ToolCard key={`related:${item.slug}`} item={item} onOpen={openTool} favorite={ownPreferences.favorites.includes(item.slug)} onFavorite={toggleFavorite} />)}</div>
        </section>}
      </div>}
      <div className="eylo-tools-results-heading mt-8 flex flex-wrap items-end justify-between gap-2 border-b border-border/70 pb-3">
        <div><h2 className="text-lg font-semibold tracking-tight text-foreground">Explore the EYLO ecosystem</h2></div>
        <p role="status" className="text-sm font-medium text-muted-foreground">{matches.length} {matches.length === 1 ? 'tool' : 'tools'} available</p>
      </div>
      {matches.length ? <div className="mt-5 space-y-8">
        {groupedMatches.map(({ name, Icon, tone, description, items }) => <section key={name} className="eylo-tool-group" aria-labelledby={`tool-group-${tone}`}>
          <div className="mb-3 flex items-center gap-3">
            <span className="eylo-tool-group-icon grid h-9 w-9 shrink-0 place-items-center rounded-xl" data-tool-category={tone} aria-hidden="true"><Icon size={17} /></span>
            <div className="min-w-0"><h3 id={`tool-group-${tone}`} className="text-[15px] font-bold text-foreground">{name}</h3><p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p></div>
            <span className="ml-auto shrink-0 text-xs font-medium text-muted-foreground">{items.length}</span>
          </div>
          <div className="eylo-tools-grid grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map(item => <ToolCard key={item.slug + ':' + item.category} item={item} tone={tone} Icon={Icon} onOpen={openTool} favorite={ownPreferences.favorites.includes(item.slug)} onFavorite={toggleFavorite} />)}
          </div>
        </section>)}
      </div> : <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-10 text-center">
        <h2 className="text-base font-semibold">No tools found</h2>
        <p className="mt-2 text-sm text-muted-foreground">Try another term or clear the category filter.</p>
          <button type="button" onClick={() => { setQuery(''); setCategory('All'); searchInput.current?.focus(); }} className="mt-4 min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Show all tools</button>
      </div>}
      </section>
    </div>
  );
}

function ToolCard({ item, tone = undefined, Icon = undefined, onOpen, favorite, onFavorite }) {
  const visual = CATEGORY_VISUALS[item.category];
  const CardIcon = Icon || visual?.Icon || Shapes;
  const cardTone = tone || visual?.tone || 'specialized';
  return (
    <article data-tool-category={cardTone} className="eylo-tool-card group flex min-h-[164px] min-w-0 flex-col rounded-2xl border border-border/80 bg-card p-4 shadow-sm transition-colors motion-reduce:transition-none focus-within:border-primary/40 sm:p-5">
      <div className="eylo-tool-card-top flex items-center justify-between gap-3">
        <span className="eylo-tool-icon grid h-9 w-9 shrink-0 place-items-center rounded-lg" aria-hidden="true"><CardIcon size={20} strokeWidth={1.8} /></span>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          <span className="eylo-tool-category rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em]">{item.category}</span>
          <button type="button" aria-label={`${favorite ? 'Remove' : 'Add'} ${item.title} ${favorite ? 'from' : 'to'} favorites`} aria-pressed={favorite} onClick={event => onFavorite(event, item)} className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <Star size={16} aria-hidden="true" fill={favorite ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>
      <Link to={toolHref(item)} onClick={() => onOpen(item)} aria-label={`${item.title}: ${item.description}`} className="mt-3 flex flex-1 flex-col rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <h3 className="break-words text-[15px] font-bold leading-6 tracking-[-0.02em] text-foreground group-hover:text-primary">{item.title}</h3>
        <p className="mt-1 flex-1 break-words text-sm leading-6 text-muted-foreground">{item.description}</p>
        <span className="eylo-tool-open mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary">Open tool <ArrowRight size={14} aria-hidden="true" /></span>
      </Link>
    </article>
  );
}

function ProjectChooser({ config }) {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const preferredProjectId = searchParams.get("project_id");
  if (!user?.id) return <main className="eylo-page">Sign in to open a private project.</main>;
  return <OwnedProjectChooser key={JSON.stringify([user.id, preferredProjectId])} config={config} ownerId={user.id} preferredProjectId={preferredProjectId} />;
}

function OwnedProjectChooser({ config, ownerId, preferredProjectId }) {
  const generation = useRef(0);
  const pageOperation = useRef(null);
  const [pageError, setPageError] = useState("");
  const [projectSearch, setProjectSearch] = useState("");
  const [projects, setProjects] = useState([]),
    [selected, setSelected] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    let active = true;
    const request = ++generation.current;
    pageOperation.current = null;
    setLoading(true); setError(""); setPageError(""); setSelected(""); setProjects([]);
    setHasMore(false); setOffset(0); setLoadingMore(false);
    void (async () => {
      try {
        const page = await base44.entities.Project.listPage("-updated_date", 100, 0, ownerId);
        let rows = page.items;
        if (preferredProjectId && !rows.some(project => project.id === preferredProjectId)) {
          const exact = await base44.entities.Project.get(preferredProjectId, ownerId);
          if (!exact || exact.id !== preferredProjectId) throw new Error("Requested project unavailable.");
          rows = [exact, ...rows];
        }
        if (!active || generation.current !== request) return;
        if (!Array.isArray(rows) || (page.hasMore && !page.items.length)) throw new Error("Invalid project page.");
        setProjects(rows);
        setHasMore(page.hasMore);
        setOffset(page.items.length);
        if (preferredProjectId) setSelected(preferredProjectId);
        else if (rows.length === 1 && !page.hasMore) setSelected(rows[0].id);
      } catch {
        if (active) setError("Private projects could not be loaded. Check access and retry.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; generation.current += 1; pageOperation.current = null; };
  }, [ownerId, preferredProjectId, retry]);

  async function loadMore() {
    if (!hasMore || loading || loadingMore || pageOperation.current) return;
    const request = generation.current;
    const operation = {}; pageOperation.current = operation;
    const isCurrent = () => generation.current === request && pageOperation.current === operation;
    setLoadingMore(true); setPageError("");
    try {
      const page = await base44.entities.Project.listPage("-updated_date", 100, offset, ownerId);
      if (!isCurrent()) return;
      if (!Array.isArray(page.items) || (page.hasMore && !page.items.length)) throw new Error("Invalid project page.");
      setProjects(current => {
        const seen = new Set(current.map(project => project.id));
        return [...current, ...page.items.filter(project => { if (seen.has(project.id)) return false; seen.add(project.id); return true; })];
      });
      setOffset(offset + page.items.length);
      setHasMore(page.hasMore);
    } catch {
      if (isCurrent()) setPageError("More projects could not be loaded. Your selection is unchanged. Retry to continue.");
    } finally {
      if (isCurrent()) { pageOperation.current = null; setLoadingMore(false); }
    }
  }
  const filteredProjects = projects.filter(project => project.id === selected || String(project.title || "").toLowerCase().includes(projectSearch.toLowerCase()));
  return (
    <main className="eylo-page mx-auto max-w-3xl space-y-5">
      <Link to="/tools">All tools</Link>
      <header className="rounded-2xl border border-border bg-card p-5 sm:p-8"><h1 className="eylo-page-heading break-words">{config.title}</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">{config.description}</p></header>
      {error && <div role="alert" className="space-y-2"><p>{error}</p><button type="button" className={button} disabled={loading || loadingMore} onClick={() => setRetry(value => value + 1)}>Retry project list</button></div>}
      {loading && <p role="status">Loading private projects…</p>}
      {(projects.length > 10 || hasMore) && (
        <label className="block text-sm">
          Find a project
          <input type="search" value={projectSearch} onChange={event => setProjectSearch(event.target.value)}
            placeholder="Search loaded projects by name" className={input} />
        </label>
      )}
      <label className="block text-sm">
        Private project
        <select
          className={input}
          disabled={loading || !projects.length}
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          <option value="">Choose a project</option>
          {filteredProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      {pageError && <p role="alert" className="text-sm text-destructive">{pageError}</p>}
      {hasMore && <button type="button" className={button} disabled={loading || loadingMore} onClick={() => void loadMore()}>{loadingMore ? "Loading more projects…" : pageError ? "Retry loading more projects" : "Load more projects"}</button>}
      {hasMore && <p className="text-xs text-muted-foreground">Search filters loaded projects only. Load additional pages for older projects.</p>}
      {!loading && !error && !projects.length && <p className="text-sm text-muted-foreground">No projects yet. Create one to begin using this tool.</p>}
      {!loading && selected && projects.some(project => project.id === selected) && (
        <Link
          className={button}
          to={
            projectDestination(config.slug, selected) ?? (config.slug === "spreadsheets"
              ? `/projects/${selected}/spreadsheet`
              : `/projects/${selected}/workbench/${config.slug}`)
          }
        >
          Open {config.title}
        </Link>
      )}
      <Link className="block text-sm text-primary" to="/projects?new=1">
        Create project
      </Link>
    </main>
  );
}
