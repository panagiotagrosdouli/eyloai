import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, BookOpen, BriefcaseBusiness, FlaskConical, FolderKanban, GraduationCap, Handshake, Shapes } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { PRODUCT_TOOLS } from "@/lib/product-registry.mjs";
import PersonalTools from "@/components/products/PersonalTools";
import {
  workspaceInput as input,
  workspaceButton as button,
} from "@/components/projects/ProjectDocumentWorkspace";
export default function ProductTools() {
  const { tool } = useParams();
  const config = PRODUCT_TOOLS.find((p) => p.slug === tool);
  if (!tool) return <ToolDirectory />;
  if (!config) return <main className="eylo-page">Unknown tool.</main>;
  return config.kind === "project" || config.kind === "personal-project" ? (
    <ProjectChooser key={tool} config={config} />
  ) : (
    <PersonalTools key={tool} tool={tool} />
  );
}

const DIRECT_TOOLS = [
  { slug: 'research-journey', title: 'Research journey', description: 'Connect a question, saved evidence, review methods and thesis writing.', href: '/research-journey', category: 'Research' },
  { slug: 'thesis-studio', title: 'Organize my thesis', description: 'Open a research project to plan thesis writing and evidence.', href: '/projects', category: 'Research' },
  { slug: 'paper-summary', title: 'Understand a scientific paper', description: 'Open saved publications and request evidence-aware help from EYRA.', href: '/library', category: 'Research' },
  { slug: 'study-plan-goal', title: 'Make a study plan', description: 'Schedule courses, reading and exam preparation.', href: '/study-planner', category: 'Learning' },
  { slug: 'document-editor', title: 'Create document', description: 'Write and save a research document.', href: '/documents/new', category: 'Workspace' },
  { slug: 'workspace-search', title: 'Search my workspace', description: 'Find saved notes, projects and research.', href: '/workspace/search', category: 'Workspace' },
  { slug: 'time-tracker', title: 'Time tracker', description: 'Track time spent on project work.', href: '/time-tracker', category: 'Workspace' },
  { slug: 'life-tasks', title: 'Tasks and priorities', description: 'Keep personal and project-linked tasks organized.', href: '/life', category: 'Workspace' },
  { slug: 'goals', title: 'Goals', description: 'Set and review milestones for longer-term goals.', href: '/life/goals', category: 'Workspace' },
  { slug: 'habits', title: 'Habits', description: 'Maintain and review recurring routines.', href: '/habits', category: 'Workspace' },
  { slug: 'history', title: 'Discovery history', description: 'Return to earlier research searches.', href: '/history', category: 'Research' },
  { slug: 'activity', title: 'Activity history', description: 'Review changes to private workspace records.', href: '/activity', category: 'Workspace' },
  { slug: 'saved-ideas', title: 'Idea workspace', description: 'Capture and develop research ideas.', href: '/ideas', category: 'Workspace' },
  { slug: 'for-you', title: 'For you', description: 'Review updates informed by saved research context.', href: '/foryou', category: 'Research' },
  { slug: 'careers', title: 'Research careers', description: 'Explore academic and research roles.', href: '/workspace/careers', category: 'Funding' },
  { slug: 'challenges', title: 'Open challenges', description: 'Discover research and innovation challenges.', href: '/challenges', category: 'Funding' },
  { slug: 'executive-briefing', title: 'Executive briefing', description: 'Review a sourced summary of priorities and risks.', href: '/briefing', category: 'Specialized tools' },
  { slug: 'scenario-planner', title: 'Scenario planner', description: 'Compare possible future project directions.', href: '/labs/scenario', category: 'Specialized tools' },
  { slug: 'professional-path', title: 'Professional path', description: 'Plan professional development.', href: '/labs/professional-path', category: 'Specialized tools' },
  { slug: 'research-landscape', title: 'Research landscape', description: 'Compare approaches and evidence gaps.', href: '/labs/research-landscape', category: 'Research' },
  { slug: 'team-planner', title: 'Team planner', description: 'Explore roles and collaboration fit.', href: '/labs/team', category: 'Collaboration' },
  { slug: 'impact-review', title: 'Impact review', description: 'Test research impact assumptions.', href: '/labs/impact', category: 'Research' },
  { slug: 'voice-workspace', title: 'Voice workspace', description: 'Dictate a research question.', href: '/labs/voice', category: 'Specialized tools' },
  { slug: 'pitch-deck', title: 'Pitch deck builder', description: 'Prepare a sourced presentation.', href: '/pitchdeck', category: 'Specialized tools' },
  { slug: 'institution', title: 'Institution analytics', description: 'Review permitted institutional workspace activity.', href: '/institution', category: 'Specialized tools' },
  { slug: 'notifications', title: 'Notifications', description: 'Review your recent workspace notifications.', href: '/notifications', category: 'Workspace' },
  { slug: 'settings', title: 'Settings', description: 'Adjust preferences, accessibility and access.', href: '/settings', category: 'Specialized tools' },
  { slug: 'profile', title: 'Profile', description: 'Manage your research identity and interests.', href: '/profile', category: 'Workspace' },
  { slug: 'plans', title: 'Plans and access', description: 'Review subscription and feature availability.', href: '/pricing', category: 'Specialized tools' },
  { slug: 'meeting-workflows', title: 'Task workflows', description: 'Review stored workflows and run history.', href: '/automations', category: 'Workspace' },
  { slug: 'research-discovery', title: 'Research discovery', description: 'Find publications and examine source evidence.', href: '/search', category: 'Research' },
  { slug: 'literature-review', title: 'Literature review protocol', description: 'Plan, screen and document a reproducible review.', href: '/literature-review', category: 'Research' },
  { slug: 'research-gaps', title: 'Research gap finder', description: 'Compare saved studies and examine evidence gaps.', href: '/research-gaps', category: 'Research' },
  { slug: 'data-lab', title: 'Research Data Lab', description: 'Analyze CSV data privately in your browser.', href: '/labs/data', category: 'Research' },
  { slug: 'knowledge-graph', title: 'Knowledge graph', description: 'Explore connections supported by saved research.', href: '/knowledge-graph', category: 'Research' },
  { slug: 'researchers', title: 'Find researchers', description: 'Identify potential collaborators from their work.', href: '/researchers', category: 'Research' },
  { slug: 'funding', title: 'Funding and calls', description: 'Find opportunities and check their official source.', href: '/opportunities', category: 'Funding' },
  { slug: 'grant-builder', title: 'Grant workspace', description: 'Prepare and track research grant applications.', href: '/grant-builder', category: 'Funding' },
  { slug: 'opportunity-radar', title: 'Opportunity review', description: 'Compare funding options against project context.', href: '/radar', category: 'Funding' },
  { slug: 'projects', title: 'Projects', description: 'Keep your research tasks, records and evidence together.', href: '/projects', category: 'Workspace' },
  { slug: 'library', title: 'Library', description: 'Return to saved papers, researchers and opportunities.', href: '/library', category: 'Workspace' },
  { slug: 'notes', title: 'Notes', description: 'Capture ideas and link notes to projects.', href: '/notes', category: 'Workspace' },
  { slug: 'files', title: 'Files', description: 'Organize research files with version history.', href: '/files', category: 'Workspace' },
  { slug: 'meetings', title: 'Meetings', description: 'Capture decisions and follow-up actions.', href: '/meetings', category: 'Workspace' },
  { slug: 'calendar', title: 'Calendar', description: 'Manage study sessions, events and deadlines.', href: '/calendar', category: 'Workspace' },
  { slug: 'study-planner', title: 'Study planner', description: 'Plan study sessions, courses and exams.', href: '/study-planner', category: 'Learning' },
  { slug: 'learn', title: 'Learn', description: 'Continue lessons and saved learning paths.', href: '/learn', category: 'Learning' },
  { slug: 'flashcards', title: 'Flashcards', description: 'Practice recall with saved study cards.', href: '/flashcards', category: 'Learning' },
  { slug: 'quiz-generator', title: 'Quiz generator', description: 'Create and review self-assessment quizzes.', href: '/quiz-generator', category: 'Learning' },
];
const toolHref = item => item.href || (item.kind === 'offline' ? '/offline' : item.kind === 'collaboration' ? '/collaboration/' + item.slug : '/tools/' + item.slug);
const toolCategory = item => item.category || (item.kind === 'collaboration' ? 'Collaboration' : item.kind === 'project' || item.kind === 'personal-project' ? 'Workspace' : 'Specialized tools');
const INTENT_ALIASES = {
  'research-discovery': 'research topic paper scientific publication scholarly article find literature',
  'paper-summary': 'explain understand summarize analyse analyze scientific paper study reading article',
  'literature-review': 'systematic review prisma screening evidence synthesis methods',
  'thesis-studio': 'dissertation doctoral thesis masters proposal organize write plan',
  'research-gaps': 'find gaps missing evidence research question',
  'grant-builder': 'funding application grant proposal write',
  funding: 'call scholarships grants research funding opportunities',
  'study-plan-goal': 'need a study plan schedule studying',
  'study-planner': 'study plan exams syllabus course timetable',
  'knowledge-graph': 'concept map network related papers',
  'data-lab': 'csv dataset statistics analysis',
  'projects': 'create research project start project',
};
const SEARCH_STOPWORDS = new Set(['i','a','an','the','to','for','my','me','want','need','would','like','how','do','can','please','help','with','some','and','of','on','in']);
function matchesIntent(item, rawQuery) {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  const haystack = [item.title, item.description, item.category, item.slug, INTENT_ALIASES[item.slug] || ''].join(' ').toLowerCase();
  if (haystack.includes(query)) return true;
  const terms = query.replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter(term => term.length > 1 && !SEARCH_STOPWORDS.has(term));
  return terms.length > 0 && terms.every(term => haystack.includes(term));
}

const DIRECTORY = [...DIRECT_TOOLS, ...PRODUCT_TOOLS.map(item => ({ ...item, category: toolCategory(item) }))];
const CATEGORIES = ['All', 'Research', 'Workspace', 'Learning', 'Funding', 'Collaboration', 'Specialized tools'];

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
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const matches = useMemo(() => DIRECTORY.filter(item =>
    (category === 'All' || item.category === category)
    && matchesIntent(item, query)
  ), [query, category]);
  const groupedMatches = useMemo(() => CATEGORIES.slice(1).map(name => ({
    name,
    ...CATEGORY_VISUALS[name],
    description: CATEGORY_COPY[name],
    items: matches.filter(item => item.category === name),
  })).filter(group => group.items.length), [matches]);

  return (
    <div className="eylo-page eylo-tools-page mx-auto max-w-[1440px]">
      <div className="eylo-tools-hero relative overflow-hidden rounded-[28px] border border-border/80 bg-gradient-to-br from-card via-card to-primary/5 px-5 py-7 shadow-sm sm:px-9 sm:py-9">
        <p className="eylo-tools-eyebrow mb-4 inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-primary"><Shapes size={13} aria-hidden="true" /> Tool directory</p>
        <h1 className="eylo-page-heading">What would you like to do?</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-7 text-muted-foreground">A connected set of tools for research, learning and the work around it. Find a workflow by name or explore a category.</p>
      </div>
      <section aria-label="Browse EYLO tools" className="eylo-tools-browser mt-7">
      <div className="eylo-tools-search-wrap">
        <label htmlFor="tool-directory-search" className="mb-3 block text-sm font-semibold text-foreground">Find a tool or task</label>
        <div className="eylo-tools-search relative">
          <BookOpen size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input id="tool-directory-search" type="search" value={query} onChange={event => setQuery(event.target.value)}
            placeholder="Try literature review, study plan, funding…" className="min-h-14 w-full rounded-2xl border border-border bg-card pl-12 pr-5 text-base text-foreground shadow-sm placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/10" />
        </div>
      </div>
      <div role="group" aria-label="Tool category" className="eylo-tools-categories mt-5 flex flex-wrap gap-2">
        {CATEGORIES.map(name => <button key={name} type="button" onClick={() => setCategory(name)} aria-pressed={category === name}
          className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${category === name ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-secondary'}`}>{name}</button>)}
      </div>
      <div className="eylo-tools-results-heading mt-7 flex flex-wrap items-end justify-between gap-2 border-b border-border/70 pb-3">
        <div><h2 className="text-lg font-semibold tracking-tight text-foreground">Explore the EYLO ecosystem</h2><p className="mt-1 text-sm text-muted-foreground">Choose a category, or search across every available workflow.</p></div>
        <p role="status" className="text-sm font-medium text-muted-foreground">{matches.length} {matches.length === 1 ? 'tool' : 'tools'} available</p>
      </div>
      {matches.length ? <div className="mt-3 space-y-8">
        {groupedMatches.map(({ name, Icon, tone, description, items }) => <section key={name} className="eylo-tool-group" aria-labelledby={`tool-group-${tone}`}>
          <div className="mb-3 flex items-center gap-3">
            <span className="eylo-tool-group-icon grid h-9 w-9 shrink-0 place-items-center rounded-xl" data-tool-category={tone} aria-hidden="true"><Icon size={17} /></span>
            <div className="min-w-0"><h3 id={`tool-group-${tone}`} className="text-[15px] font-bold text-foreground">{name}</h3><p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p></div>
            <span className="ml-auto shrink-0 text-xs font-medium text-muted-foreground">{items.length}</span>
          </div>
          <div className="eylo-tools-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {items.map(item => <Link key={item.slug + ':' + item.category} to={toolHref(item)} aria-label={item.title + ': ' + item.description}
              data-tool-category={tone}
              className="eylo-tool-card group flex min-h-[206px] flex-col rounded-2xl border border-border/80 bg-card p-5 shadow-sm transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              <span className="eylo-tool-card-top flex items-center justify-between gap-3">
                <span className="eylo-tool-icon grid h-11 w-11 shrink-0 place-items-center rounded-[14px]" aria-hidden="true"><Icon size={20} strokeWidth={1.8} /></span>
                <span className="eylo-tool-category rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em]">{item.category}</span>
              </span>
              <h4 className="mt-5 text-[16px] font-bold leading-6 tracking-[-0.02em] text-foreground group-hover:text-primary">{item.title}</h4>
              <p className="mt-2 flex-1 text-[13px] leading-[1.65] text-muted-foreground">{item.description}</p>
              <span className="eylo-tool-open mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary">Open tool <ArrowRight size={14} aria-hidden="true" /></span>
            </Link>)}
          </div>
        </section>)}
      </div> : <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-10 text-center">
        <h2 className="text-base font-semibold">No tools found</h2>
        <p className="mt-2 text-sm text-muted-foreground">Try another term or clear the category filter.</p>
        <button type="button" onClick={() => { setQuery(''); setCategory('All'); }} className="mt-4 min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Show all tools</button>
      </div>}
      </section>
    </div>
  );
}

function ProjectChooser({ config }) {
  const [searchParams] = useSearchParams();
  const preferredProjectId = searchParams.get("project_id");
  const [projectSearch, setProjectSearch] = useState("");
  const [projects, setProjects] = useState([]),
    [selected, setSelected] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void base44.entities.Project.list("-updated_date", 1000)
      .then((rows) => {
        if (active) {
          setProjects(rows);
          const requested = rows.find(project => project.id === preferredProjectId);
          if (requested) setSelected(requested.id);
          else if (rows.length === 1) setSelected(rows[0].id);
        }
      })
      .catch(() => {
        if (active) setError("Private projects could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [preferredProjectId]);
  const filteredProjects = projects.filter(project => project.id === selected || String(project.title || "").toLowerCase().includes(projectSearch.toLowerCase()));
  return (
    <main className="eylo-page mx-auto max-w-3xl space-y-5">
      <Link to="/tools">All tools</Link>
      <h1 className="text-2xl font-bold">{config.title}</h1>
      <p>{config.description}</p>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading private projects…</p>}
      {projects.length > 10 && (
        <label className="block text-sm">
          Find a project
          <input type="search" value={projectSearch} onChange={event => setProjectSearch(event.target.value)}
            placeholder="Search projects by name" className={input} />
        </label>
      )}
      <label className="block text-sm">
        Private project
        <select
          className={input}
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
      {!loading && !projects.length && <p className="text-sm text-muted-foreground">No projects yet. Create one to begin using this tool.</p>}
      {selected && (
        <Link
          className={button}
          to={
            config.slug === "spreadsheets"
              ? `/projects/${selected}/spreadsheet`
              : `/projects/${selected}/workbench/${config.slug}`
          }
        >
          Open {config.title}
        </Link>
      )}
      <Link className="block text-sm text-primary" to="/projects">
        Create or manage projects
      </Link>
    </main>
  );
}
