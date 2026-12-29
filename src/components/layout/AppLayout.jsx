import React, { useEffect, useRef, useState } from 'react';
import './premium-workspace.css';
import './calm-shell.css';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, Award, BarChart3, BookOpen, Brain, Briefcase, CalendarDays, ChevronDown, Clock3, File, FileEdit, FilePlus2, Flame, FolderOpen, GitBranch, GraduationCap, History,
  Home, LayoutDashboard, LayoutGrid, Lightbulb, ListTodo, LogOut, Menu, Mic, NotebookPen, Presentation, Layers3, ClipboardCheck,
  Rocket, Search, Settings, Sparkles, Target, Trophy, User, Users,
  Video, X, Zap,
} from 'lucide-react';
import EyraCommandCenter from '@/components/eyra/EyraCommandCenter';
import GlobalCommandCenter from '@/components/layout/GlobalCommandCenter';
import WorkspaceBreadcrumbs from '@/components/layout/WorkspaceBreadcrumbs';
import BrandLogo, { EyraOrb } from '@/components/brand/BrandLogo';
import NotificationsBell from '@/components/monitoring/NotificationsBell';
import ServiceStatus from '@/components/system/ServiceStatus';
import ThemeToggle from '@/components/marketing/ThemeToggle';
import { useCapabilities } from '@/lib/capabilities';
import { trackActivatedReturn } from '@/lib/product-analytics';
import { useAuth } from '@/lib/AuthContext';
import { contextualToolPath } from '@/lib/product-destinations.mjs';
import { DIRECTORY, toolHref } from '@/lib/product-directory.mjs';
import { RESEARCH_STEPS, filterToolGroups } from '@/lib/tool-directory-search.mjs';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';

// Keep primary destinations stable and human-readable; secondary workflows live in All tools.
const PRIMARY_NAV = [
  { label: 'Home', path: '/home', icon: Home },
  { label: 'Discover', path: '/search', icon: Search },
  { label: 'My workspace', path: '/projects', icon: FolderOpen },
  { label: 'Library', path: '/library', icon: BookOpen },
  { label: 'Learn', path: '/learn', icon: GraduationCap },
];

const BASE44_TOP_NAV = [
  { label: 'Home', path: '/home', icon: Home },
  { label: 'Projects', path: '/projects', icon: FolderOpen },
  { label: 'EYRA Feed', path: '/foryou', icon: Sparkles },
  { label: 'Profile', path: '/profile', icon: User },
];

// Keep the five-slot phone bar stable, including the central EYRA action.
// Learning remains directly accessible in the mobile navigation menu.
const MOBILE_PRIMARY_NAV = PRIMARY_NAV.filter(item => item.path !== '/learn');
const SIDEBAR_WORKSPACE_NAV = [
  { label: 'Notes', path: '/notes', icon: NotebookPen },
  { label: 'Files', path: '/files', icon: File },
  { label: 'Tasks', path: '/life', icon: ListTodo },
];

const SIDEBAR_WORKFLOW_GROUPS = [
  { section: 'Research & analysis', items: [
    { label: 'Knowledge graph', path: '/knowledge-graph', icon: GitBranch },
    { label: 'Literature review', path: '/literature-review', icon: BookOpen },
    { label: 'Data Lab', path: '/labs/data', icon: BarChart3 },
  ] },
  { section: 'Create & learn', items: [
    { label: 'Writing', path: '/documents/new', icon: FileEdit },
    { label: 'Study planner', path: '/study-planner', icon: GraduationCap },
    { label: 'Flashcards', path: '/flashcards', icon: Layers3 },
  ] },
  { section: 'Connections & career', items: [
    { label: 'Researchers', path: '/researchers', icon: Users },
    { label: 'Careers', path: '/workspace/careers', icon: Briefcase },
    { label: 'Funding', path: '/opportunities', icon: Award },
  ] },
];

const TOOL_GROUPS = [
  {
    section: 'Research calls',
    description: 'Funding and collaboration opportunities',
    items: [
      { label: 'Researchers', path: '/researchers', icon: Users, desc: 'Find experts and collaborators' },
      { label: 'Careers', path: '/workspace/careers', icon: Briefcase, desc: 'Explore research career opportunities' },
      { label: 'Funding & calls', path: '/opportunities', icon: Award, desc: 'Search official funding records' },
    ],
  },
  {
    section: 'Workspace',
    description: 'Research work that stays connected to projects',
    items: [
      { label: 'EYLO Files', path: '/files', icon: File, desc: 'Private project files with version history' },
      { label: 'Time Tracker', path: '/time-tracker', icon: Clock3, desc: 'Track project work and Life tasks' },
      { label: 'Learn', path: '/learn', icon: GraduationCap, desc: 'Author lessons and follow saved learning paths' },
      { label: 'Quiz Generator', path: '/quiz-generator', icon: BookOpen, desc: 'Author or review quizzes and save attempts' },
      { label: 'EYLO Create', path: '/documents/new', icon: FilePlus2, desc: 'Create and version Markdown research documents' },
      { label: 'Library', path: '/library', icon: BookOpen, desc: 'Papers and people you have saved' },
      { label: 'Life', path: '/life', icon: ListTodo, desc: 'Private tasks, priorities, due dates and project links' },
      { label: 'Goals', path: '/life/goals', icon: Target, desc: 'Track personal goals with measurable milestones' },
      { label: 'Study Planner', path: '/study-planner', icon: GraduationCap, desc: 'Plan courses, syllabus items, study sessions and exam dates' },
      { label: 'Habits', path: '/habits', icon: Flame, desc: 'Track routines, check-ins and saved streak history' },
      { label: 'Flashcards', path: '/flashcards', icon: Layers3, desc: 'Review saved cards with spaced repetition' },
      { label: 'Calendar', path: '/calendar', icon: CalendarDays, desc: 'Plan private events and project deadlines' },
      { label: 'Workspace search', path: '/workspace/search', icon: Search, desc: 'Search your own notes, projects, tasks and saved research' },
      { label: 'Task automations', path: '/automations', icon: GitBranch, desc: 'Preview saved task workflows and confirmed run history' },
      { label: 'All workspace tools', path: '/tools', icon: LayoutGrid, desc: 'Private, collaborative and operational product workflows' },
      { label: 'Activity history', path: '/activity', icon: Clock3, desc: 'Review recent private workspace changes' },
      { label: 'Notes', path: '/notes', icon: NotebookPen, desc: 'Private notes with project links and version history' },
      { label: 'Knowledge graph', path: '/knowledge-graph', icon: GitBranch, desc: 'Explore source-linked research relationships' },
      { label: 'Research gap finder', path: '/research-gaps', icon: Search, desc: 'Compare saved papers and create evidence-based projects' },
      { label: 'Literature review protocol', path: '/literature-review', icon: BookOpen, desc: 'Document search methods and screen saved publications' },
      { label: 'Research Data Lab', path: '/labs/data', icon: BarChart3, desc: 'Analyze CSV data privately in your browser', badge: 'Local only' },
      { label: 'Master development roadmap', path: '/roadmap', icon: ClipboardCheck, desc: 'Manually track the 30 EYLO completion criteria', badge: 'Private' },
      { label: 'For you', path: '/foryou', icon: Sparkles, desc: 'Updates from your saved research context', badge: 'Workspace' },
      { label: 'Idea workspace', path: '/ideas', icon: Lightbulb, desc: 'Capture and develop research ideas', badge: 'Workspace' },
      { label: 'Meetings', path: '/meetings', icon: Video, desc: 'Keep notes, decisions and actions', badge: 'Workspace' },
      { label: 'Search history', path: '/history', icon: History, desc: 'Return to earlier discovery' },
      { label: 'Settings', path: '/settings', icon: Settings, desc: 'Preferences and accessibility' },
    ],
  },
  {
    section: 'Research tools',
    description: 'Planning and analysis tools',
    items: [
      { label: 'Open challenges', path: '/challenges', icon: Trophy, desc: 'Research and innovation challenges', badge: 'Live sources' },
      { label: 'Executive briefing', path: '/briefing', icon: Brain, desc: 'A sourced view of priorities and risks', badge: 'Assisted' },
      { label: 'Opportunity review', path: '/radar', icon: Zap, desc: 'Review funding against your project context', badge: 'Assisted' },
      { label: 'Research landscape', path: '/labs/research-landscape', icon: Activity, desc: 'Compare approaches and evidence gaps', badge: 'Experimental' },
      { label: 'Impact review', path: '/labs/impact', icon: Target, desc: 'Test impact assumptions and pathways', badge: 'Experimental' },
      { label: 'Scenario planner', path: '/labs/scenario', icon: Rocket, desc: 'Compare plausible project directions', badge: 'Experimental' },
      { label: 'Team planner', path: '/labs/team', icon: Users, desc: 'Explore roles and expertise fit', badge: 'Experimental' },

      { label: 'Voice workspace', path: '/labs/voice', icon: Mic, desc: 'Dictate a sourced research question', badge: 'Experimental' },
      { label: 'Grant workspace', path: '/grant-builder', icon: FileEdit, desc: 'Draft and track an application', badge: 'Assisted' },
      { label: 'Pitch deck', path: '/pitchdeck', icon: Presentation, desc: 'Build a sourced presentation', badge: 'Assisted' },
    ],
  },
  {
    section: 'Account',
    description: 'Identity and access',
    items: [
      { label: 'Profile', path: '/profile', icon: User, desc: 'Research identity and interests' },
      { label: 'Plans & access', path: '/pricing', icon: Zap, desc: 'Current access and billing status' },
      { label: 'Workspace analytics', path: '/institution', icon: LayoutDashboard, desc: 'Private activity totals', badge: 'Private' },
    ],
  },
];

// Add missing destinations once, keeping the curated labels for shared paths.
const listedPaths = new Set(TOOL_GROUPS.flatMap(group => group.items.map(item => item.path)));
const additionalTools = [];
for (const tool of DIRECTORY) {
  const path = toolHref(tool);
  if (listedPaths.has(path)) continue;
  listedPaths.add(path);
  additionalTools.push({ path, label: String(tool.title), desc: String(tool.description), icon: BookOpen });
}
TOOL_GROUPS.push({ section: 'More tools', description: '', items: additionalTools });
const ALL_TOOLS = TOOL_GROUPS.flatMap(group => group.items);
// Match the authenticated Base44 shell's first-level menu. These are aliases
// to the canonical EYLO routes below; the complete, searchable catalog lives
// at /tools and still contains every registered product.
const BASE44_TOOL_GROUPS = [
  {
    section: 'Intelligence',
    description: 'Strategic research and decision support',
    items: [
      { label: 'Executive Briefing', path: '/briefing', icon: Brain, desc: 'Strategic overview & insights' },
      { label: 'Opportunity Radar', path: '/radar', icon: Zap, desc: 'Grants, funding & calls' },
      { label: 'Future Me', path: '/labs/professional-path', icon: Rocket, desc: 'Design your future self' },
      { label: 'Future Simulator', path: '/labs/scenario', icon: Rocket, desc: 'Model 3 possible futures' },
      { label: 'Idea Vault', path: '/ideas', icon: Lightbulb, desc: 'Capture & develop ideas' },
      { label: 'Research Battlefield', path: '/labs/research-landscape', icon: Activity, desc: 'Competitive landscape' },
      { label: 'Impact Predictor', path: '/labs/impact', icon: Target, desc: 'Predict success probability' },
    ],
  },
  {
    section: 'Tools',
    description: 'Research, collaboration and workspace tools',
    items: [
      { label: 'Knowledge Library', path: '/library', icon: BookOpen, desc: 'Papers & researchers' },
      { label: 'Researchers', path: '/researchers', icon: Users, desc: 'Find collaborators' },
      { label: 'Dream Team', path: '/labs/team', icon: Users, desc: 'Build your team' },
      { label: 'Opportunities', path: '/opportunities', icon: Award, desc: 'Grants & accelerators' },
      { label: 'Meetings', path: '/meetings', icon: Video, desc: 'Calls & notes' },
      { label: 'Challenges', path: '/challenges', icon: Trophy, desc: 'Competitions & prizes' },
    ],
  },
  {
    section: 'Account',
    description: 'Preferences and access',
    items: [
      { label: 'Settings', path: '/settings', icon: Settings, desc: 'Preferences & account' },
      { label: 'Pricing', path: '/pricing', icon: Zap, desc: 'Plans & features' },
    ],
  },
];

const FEATURED_TOOL_PATHS = new Set(BASE44_TOOL_GROUPS.flatMap(group => group.items.map(item => item.path)));
const FEATURED_TOOL_GROUPS = BASE44_TOOL_GROUPS
  .map(group => ({ ...group, items: group.items.filter(item => FEATURED_TOOL_PATHS.has(item.path)) }))
  .filter(group => group.items.length > 0);

function FinderGuide({ groups, query, onNavigate }) {
  const { pathname } = useLocation();
  const count = groups.reduce((sum, group) => sum + group.items.length, 0);
  return (
    <>
      <p role="status" aria-atomic="true" className="mt-2 text-sm text-muted-foreground">
        {query.trim() && (count ? count + (count === 1 ? ' matching tool' : ' matching tools') : 'No matching tools. Try a shorter search or choose a step below.')}
      </p>
      {(!query.trim() || !count) && (
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer rounded-lg py-3 font-semibold text-primary focus-visible:outline focus-visible:outline-2">Research steps</summary>
          <ol>
            {RESEARCH_STEPS.map(([step, action, path]) => (
              <li key={step}>
                <Link to={contextualToolPath(path, pathname)} onClick={onNavigate}
                  className="flex min-h-11 flex-col justify-center rounded-lg px-2 py-1 hover:bg-secondary focus-visible:outline focus-visible:outline-2">
                  <strong>{step}</strong>
                  <span className="text-xs text-muted-foreground">{action}</span>
                </Link>
              </li>
            ))}
          </ol>
        </details>
      )}
    </>
  );
}

function ToolLink({ item, active, onNavigate = undefined }) {
  const Icon = item.icon;
  const { pathname } = useLocation();
  const { t } = useInterfaceLocale();
  return (
    <Link
      to={contextualToolPath(item.path, pathname)}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`group flex min-h-12 items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
        active ? 'border-primary/15 bg-secondary/60' : 'border-transparent hover:bg-secondary/50'
      }`}
    >
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${active ? 'border-primary/20 bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground group-hover:text-foreground'}`}>
        <Icon size={15} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className={`truncate text-sm font-semibold ${active ? 'text-primary' : 'text-foreground'}`}>{t(item.label)}</span>
          {item.badge && <span className="truncate text-[10px] font-normal text-muted-foreground">{item.badge}</span>}
        </span>
        {item.desc && <span className="mt-1 text-xs leading-5 text-muted-foreground">{item.desc}</span>}
      </span>
    </Link>
  );
}

export default function AppLayout() {
  const location = useLocation();
  const { t } = useInterfaceLocale();
  // Pass only the route resource identifier. EYRA verifies owner/RLS and
  // retrieves the actual project context server-side on every request.
  const projectRoute = location.pathname.match(
    /^\/projects\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:\/|$)/i,
  );
  const eyraResourceContext = projectRoute ? { kind: 'project', id: projectRoute[1] } : null;
  const navigate = useNavigate();
  const { signOut, user } = useAuth();
  const ownerFirstName = String(user?.user_metadata?.full_name || user?.user_metadata?.name || '').trim().split(/\s+/)[0] || '';
  const workspaceOwnerLabel = ownerFirstName ? `${ownerFirstName}'s EYLO` : 'Your EYLO';
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [eyraOpen, setEyraOpen] = useState(false);
  const [eyraEntryUnavailable, setEyraEntryUnavailable] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toolQuery, setToolQuery] = useState('');
  const toolsRef = useRef(null);
  const base44ToolsRef = useRef(null);
  const mobilePanelRef = useRef(null);
  const mobileToggleRef = useRef(null);
  const desktopToolsToggleRef = useRef(null);
  const base44ToolsToggleRef = useRef(null);
  const { data: capabilities, loading: capabilitiesLoading } = useCapabilities();
  const aiAvailable = !capabilitiesLoading && capabilities.ai;

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError('');
    try {
      const result = await signOut();
      if (!result.ok) {
        setSignOutError(result.error?.message || 'Could not sign out. Please retry.');
        return;
      }
      // AuthContext clears private caches after a successful sign-out.
      navigate('/login', { replace: true });
    } catch {
      setSignOutError('Could not sign out. Check your connection and retry.');
    } finally {
      setSigningOut(false);
    }
  };

  const closeMobileNavigation = () => {
    setMobileOpen(false);
    setToolsOpen(false);
    setToolQuery('');
  };
  const isWorkspaceHome = location.pathname === '/home';
  const isActive = path => location.pathname === path || (path !== '/life' && location.pathname.startsWith(`${path}/`));
  const toolsActive = ALL_TOOLS.some(item => isActive(item.path)) && !PRIMARY_NAV.some(item => isActive(item.path));
  const primaryActive = item => isActive(item.path) || (item.path === '/projects' && ['/notes', '/files', '/life', '/calendar', '/workspace/search'].some(path => isActive(path)));
  const currentDestination = [...PRIMARY_NAV, ...SIDEBAR_WORKSPACE_NAV, ...ALL_TOOLS]
    .filter(item => isActive(item.path))
    .sort((a, b) => b.path.length - a.path.length)[0];
  const visibleGroups = filterToolGroups(TOOL_GROUPS, toolQuery);
  const menuGroups = toolQuery.trim() ? visibleGroups : FEATURED_TOOL_GROUPS;

  useEffect(() => { trackActivatedReturn(); }, []);

  useEffect(() => {
    const close = event => {
      if (!toolsRef.current?.contains(event.target) && !base44ToolsRef.current?.contains(event.target) && !mobilePanelRef.current?.contains(event.target)) {
        setToolsOpen(false);
        setToolQuery('');
      }
    };
    const closeWithKeyboard = event => {
      if (event.key === 'Escape' && !event.defaultPrevented && !commandOpen && !eyraOpen) {
        if (mobileOpen) mobileToggleRef.current?.focus();
        else if (toolsOpen) (base44ToolsToggleRef.current || desktopToolsToggleRef.current)?.focus();
        setToolsOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', closeWithKeyboard);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', closeWithKeyboard);
    };
  }, [commandOpen, eyraOpen, mobileOpen, toolsOpen]);

  // Do not keep a hidden mobile disclosure open when crossing the desktop breakpoint.
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const resetNavigation = () => {
      setMobileOpen(false);
      setToolsOpen(false);
      setToolQuery('');
    };
    desktop.addEventListener('change', resetNavigation);
    return () => desktop.removeEventListener('change', resetNavigation);
  }, []);

  useEffect(() => {
    // Keep the mobile search opener mounted until a destination is selected.
    if (eyraOpen) {
      setMobileOpen(false);
      setToolsOpen(false);
      setToolQuery('');
    }
  }, [eyraOpen]);

  useEffect(() => {
    const open = event => {
      if (!eyraOpen && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener('keydown', open);
    return () => window.removeEventListener('keydown', open);
  }, [eyraOpen]);

  useEffect(() => {
    const openEyra = () => {
      if (aiAvailable) setEyraOpen(true);
    };
    window.addEventListener('eylo:open-eyra', openEyra);
    return () => window.removeEventListener('eylo:open-eyra', openEyra);
  }, [aiAvailable]);

  useEffect(() => {
    if (new URLSearchParams(location.search).get('eyra') !== 'open' || capabilitiesLoading) return;
    if (aiAvailable) {
      setEyraEntryUnavailable(false);
      setEyraOpen(true);
    } else {
      setEyraEntryUnavailable(true);
    }
    const params = new URLSearchParams(location.search);
    params.delete('eyra');
    navigate({ pathname: location.pathname, search: params.toString() ? `?${params}` : '', hash: location.hash }, { replace: true });
  }, [aiAvailable, capabilitiesLoading, location.pathname, location.search, location.hash, navigate]);

  useEffect(() => {
    setToolsOpen(false);
    setMobileOpen(false);
    setToolQuery('');
  }, [location.pathname]);

  // Route changes move keyboard/screen-reader context to the new workspace content.
  useEffect(() => {
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [location.pathname]);

  return (
    <div data-sidebar-collapsed={sidebarCollapsed ? 'true' : 'false'} className={`eylo-app-canvas eylo-premium-shell base44-shell min-h-screen bg-background ${isWorkspaceHome ? "eylo-home-layout" : ""}`}>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-[100] focus:rounded-lg focus:bg-background focus:p-3">Skip to content</a>
          <nav id="desktop-workspace-sidebar" className="eylo-primary-navigation eylo-premium-sidebar hidden lg:flex premium-sidebar" aria-label="Workspace navigation">
            <div className="premium-sidebar-brand">
              <Link to="/home" aria-label="EYLO workspace home in sidebar" className="premium-sidebar-logo"><BrandLogo brand="eylo" size="compact" priority /></Link>
              <button type="button" className="premium-sidebar-toggle" aria-label={sidebarCollapsed ? 'Expand workspace sidebar' : 'Collapse workspace sidebar'} aria-expanded={!sidebarCollapsed} onClick={() => { setSidebarCollapsed(value => !value); setToolsOpen(false); setToolQuery(''); }}><Menu size={19} aria-hidden="true" /></button>
            </div>
            <button type="button" onClick={() => setEyraOpen(true)} disabled={!aiAvailable} title={aiAvailable ? 'Ask EYRA' : 'EYRA unavailable'} aria-label={aiAvailable ? 'Ask EYRA' : 'EYRA unavailable'} className="premium-sidebar-link premium-sidebar-eyra">
              <Sparkles size={19} aria-hidden="true" /><span className="premium-sidebar-label">Ask EYRA</span>
            </button>
            <div className="premium-sidebar-caption"><span className="premium-sidebar-label">{t('Research workspace')}</span><span className="premium-sidebar-label text-[10px] normal-case tracking-normal text-muted-foreground">{workspaceOwnerLabel}</span></div>
            {PRIMARY_NAV.map(item => {
              const Icon = item.icon;
              const active = isActive(item.path);
              return (
                <Link key={item.path} to={item.path} aria-current={active ? 'page' : undefined} title={item.label}
                  className="premium-sidebar-link">
                  <Icon size={19} aria-hidden="true" /><span className="premium-sidebar-label">{t(item.label)}</span>
                </Link>
              );
            })}

            <div className="premium-sidebar-caption"><span className="premium-sidebar-label">Organize</span></div>
            {SIDEBAR_WORKSPACE_NAV.map(item => {
              const Icon = item.icon;
              return <Link key={item.path} to={item.path} title={item.label} aria-current={isActive(item.path) ? 'page' : undefined} className="premium-sidebar-link"><Icon size={19} aria-hidden="true" /><span className="premium-sidebar-label">{t(item.label)}</span></Link>;
            })}
            <div ref={toolsRef} className="premium-sidebar-tools">
              <button ref={desktopToolsToggleRef} type="button" onClick={() => { if (sidebarCollapsed) { setSidebarCollapsed(false); setToolsOpen(true); } else setToolsOpen(value => !value); }} aria-expanded={toolsOpen} aria-controls={toolsOpen ? "desktop-tool-directory" : undefined} aria-label={t('All tools')} title={t('All tools')}
                className={`premium-sidebar-link ${toolsActive ? 'premium-sidebar-active' : ''}`}>
                <LayoutGrid size={19} aria-hidden="true" /><span className="premium-sidebar-label">{t('All tools')}</span><ChevronDown size={14} className={`premium-sidebar-label ml-auto transition-transform ${toolsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>

              {toolsOpen && (
                <div id="desktop-tool-directory" className="premium-sidebar-finder mt-2 rounded-xl border border-border bg-popover p-3" role="region" aria-label="All tools quick finder">
                  <label className="relative block">
                    <span className="sr-only">{t('Find a tool…')}</span>
                    <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input type="search" value={toolQuery} onChange={event => setToolQuery(event.target.value)} autoFocus placeholder={t('Find a tool…')}
                      className="min-h-12 w-full rounded-xl border border-border bg-background pl-10 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/10" />
                  </label>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3"><span className="text-sm font-semibold text-foreground">{toolQuery.trim() ? t('Matching tools') : t('Popular workflows')}</span><Link to="/tools" className="text-sm font-semibold text-primary hover:underline">{t('Browse all tools')}</Link></div>
                   <div className="mt-4 grid max-h-[min(52dvh,370px)] gap-3 overflow-y-auto overscroll-contain pr-1">
                    <FinderGuide groups={menuGroups} query={toolQuery} onNavigate={closeMobileNavigation} />
                    {menuGroups.map(group => (
                      <section key={group.section}>
                        <p className="mb-2 px-2 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{group.section}</p>
                        {group.items.map(item => <ToolLink key={item.path} item={item} active={isActive(item.path)} />)}
                      </section>
                    ))}
                  </div>
                  <p className="mt-4 border-t border-border/70 pt-3 text-xs text-muted-foreground">Find the full list of research, learning and workspace features in the <Link to="/tools" className="font-semibold text-primary hover:underline">tool directory</Link>.</p>
                </div>
              )}
            </div>
            <div className="premium-sidebar-footer">
              <Link to="/settings" title="Settings" aria-current={isActive('/settings') ? 'page' : undefined} className="premium-sidebar-link"><Settings size={19} aria-hidden="true" /><span className="premium-sidebar-label">Settings</span></Link>
              <Link to="/profile" title="Profile" aria-current={isActive('/profile') ? 'page' : undefined} className="premium-sidebar-link"><User size={19} aria-hidden="true" /><span className="premium-sidebar-label">Profile</span></Link>
            </div>
          </nav>
      <header className="eylo-workspace-header sticky top-0 z-50 border-b border-border/70 bg-card/95 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex h-[4.75rem] max-w-[1440px] items-center gap-2 px-4 sm:px-6 lg:px-4 xl:gap-3 xl:px-10">
          <Link to="/home" aria-label="EYLO workspace home" className="base44-topbar-logo mr-1 flex shrink-0 items-center xl:mr-3">
            <BrandLogo brand="eylo" size="nav" priority />
          </Link>
          <div className="base44-topbar-shell hidden min-w-0 flex-1 items-center gap-3 lg:flex">
            <nav aria-label="Primary workspace navigation" className="base44-topbar-links flex min-w-0 items-center gap-1">
              {BASE44_TOP_NAV.map(item => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return <Link key={item.path} to={item.path} aria-current={active ? 'page' : undefined} className={`base44-topbar-link ${active ? 'is-active' : ''}`}><Icon size={15} aria-hidden="true" /><span>{t(item.label)}</span></Link>;
              })}
            </nav>
            <div ref={base44ToolsRef} className="relative shrink-0">
              <button ref={base44ToolsToggleRef} type="button" onClick={() => setToolsOpen(value => !value)} aria-expanded={toolsOpen} aria-controls={toolsOpen ? 'base44-tools-menu' : undefined} className="base44-tools-button"><LayoutGrid size={15} aria-hidden="true" /><span>{t('Tools')}</span><ChevronDown size={14} className={toolsOpen ? 'rotate-180' : ''} aria-hidden="true" /></button>
              {toolsOpen && <div id="base44-tools-menu" className="base44-tools-menu" role="region" aria-label="EYLO tools">
                <label className="relative block"><span className="sr-only">{t('Find a tool…')}</span><Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input type="search" value={toolQuery} onChange={event => setToolQuery(event.target.value)} autoFocus placeholder={t('Find a tool…')} className="min-h-11 w-full rounded-xl border border-border bg-background pl-10 pr-3 text-sm outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10" /></label>
                <div className="mt-3 flex items-center justify-between border-b border-border pb-3"><span className="text-sm font-semibold">{toolQuery.trim() ? t('Matching tools') : t('Popular workflows')}</span><Link to="/tools" onClick={closeMobileNavigation} className="text-xs font-semibold text-primary hover:underline">{t('Browse all tools')}</Link></div>
                <div className="mt-3 max-h-[min(60dvh,30rem)] space-y-4 overflow-y-auto pr-1">
                  <p role="status" aria-atomic="true" className="text-sm text-muted-foreground">
                    {toolQuery.trim() && (menuGroups.reduce((sum, group) => sum + group.items.length, 0) || 'No matching tools.')}
                  </p>
                  {menuGroups.map(group => <section key={group.section}><p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-[.12em] text-muted-foreground">{group.section}</p><div className="grid gap-1">{group.items.map(item => <ToolLink key={item.path} item={item} active={isActive(item.path)} onNavigate={closeMobileNavigation} />)}</div></section>)}
                </div>
              </div>}
            </div>
            <span className="base44-online-status">{capabilitiesLoading ? 'Checking EYRA' : capabilities.ai ? 'EYRA configured' : 'EYRA unavailable'}</span>
          </div>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground lg:hidden sm:text-base" aria-current="page">
            {t(currentDestination?.label || 'Research workspace')}
          </span>



          <div className="premium-topbar-title base44-legacy-title hidden min-w-0 flex-1 lg:block"><span className="premium-topbar-kicker">EYLO / WORKSPACE</span><span className="premium-topbar-heading">{currentDestination?.label || "Research, learning & work"}</span></div>
          <div className="ml-auto hidden shrink-0 items-center gap-1 md:flex xl:gap-2">
            <button type="button" onClick={() => setCommandOpen(true)} aria-label="Search everything" aria-haspopup="dialog" data-eylo-command-trigger title="Search everything (Ctrl/Cmd+K)" className="premium-global-search hidden min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary lg:inline-flex"><Search size={17} aria-hidden="true" /><span className="premium-search-label">Search anything</span><kbd className="premium-search-key" aria-hidden="true">⌘/Ctrl K</kbd></button>
            <Link to="/tools" aria-label="Browse all EYLO tools" title="Browse all EYLO tools"
              data-base44-legacy-tools
              className="hidden min-h-11 shrink-0 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary lg:inline-flex">
              <LayoutGrid size={16} aria-hidden="true" /><span>{t('All tools')}</span>
            </Link>
            <ThemeToggle variant="workspace" />
            <NotificationsBell />
            <button type="button" onClick={() => setEyraOpen(true)} disabled={!aiAvailable} title={aiAvailable ? 'Ask EYRA' : 'EYRA is unavailable on this deployment'} aria-label={aiAvailable ? 'Ask EYRA' : 'EYRA unavailable'}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-primary px-2 xl:px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-45">
              <Sparkles size={16} aria-hidden="true" /><span className="sr-only xl:not-sr-only">Ask EYRA</span>
            </button>
            <button type="button" onClick={handleSignOut} disabled={signingOut}
              className="hidden min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-border px-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50 lg:inline-flex xl:px-3"
              aria-label="Sign out of EYLO">
              <LogOut size={16} aria-hidden="true" /><span className="sr-only xl:not-sr-only">{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>

          <button type="button" onClick={() => setCommandOpen(true)} aria-label="Search everything" aria-haspopup="dialog" data-eylo-command-trigger
            className="ml-auto grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary md:ml-0 lg:hidden">
            <Search size={19} aria-hidden="true" />
          </button>
          <button ref={mobileToggleRef} type="button" onClick={() => { if (mobileOpen) closeMobileNavigation(); else setMobileOpen(true); }} aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileOpen} aria-controls={mobileOpen ? "mobile-navigation-panel" : undefined}
            className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary lg:hidden">
            {mobileOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          </button>
        </div>

        {mobileOpen && (
          <nav aria-label="Expanded mobile workspace navigation" ref={mobilePanelRef} id="mobile-navigation-panel" onKeyDown={event => { if (event.key === 'Escape' && !event.defaultPrevented && !commandOpen && !eyraOpen) { event.preventDefault(); closeMobileNavigation(); mobileToggleRef.current?.focus(); } }} className="max-h-[max(0px,calc(100dvh-4.75rem-6rem-env(safe-area-inset-bottom,0px)))] overflow-y-auto overscroll-contain border-t border-border bg-background px-4 py-4 lg:hidden">
            <div className="mx-auto max-w-xl">
              <div className="grid grid-cols-2 gap-2">
                {PRIMARY_NAV.map(item => {
                  const Icon = item.icon;
                  const active = primaryActive(item);
                  return <Link key={item.path} to={item.path} onClick={closeMobileNavigation} aria-current={active ? 'page' : undefined} className={`flex min-h-11 items-center gap-2 rounded-xl border p-3 text-sm font-medium ${active ? 'border-primary/30 bg-primary/5 text-primary' : 'border-border bg-card text-muted-foreground'}`}><Icon size={15} className="shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{item.label}</span></Link>;
                })}
              </div>
              {SIDEBAR_WORKFLOW_GROUPS.map(group => (
                <details key={group.section} className="mt-3 rounded-xl border border-border p-3">
                  <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">{group.section}</summary>
                  <div className="grid gap-1">{group.items.map(item => <ToolLink key={item.path} item={item} active={isActive(item.path)} onNavigate={closeMobileNavigation} />)}</div>
                </details>
              ))}
              <Link to="/tools" onClick={closeMobileNavigation} className="mt-3 flex min-h-11 items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-3 py-3 text-sm font-semibold text-foreground">
                <LayoutGrid size={17} aria-hidden="true" />
                <span className="flex-1">Browse all tools<span className="mt-0.5 block text-xs font-normal text-muted-foreground">See every feature and what it does</span></span>
              </Link>
              <div className="my-4 flex items-center justify-end gap-3"><ThemeToggle variant="workspace" /><ServiceStatus /></div>
              <button type="button" onClick={() => setCommandOpen(true)} aria-haspopup="dialog" className="mb-3 flex min-h-11 w-full items-center gap-2 rounded-xl border border-border px-3 text-sm font-medium"><Search size={16} />Search everything <span className="ml-auto text-xs text-muted-foreground">⌘/Ctrl K</span></button>
              <button type="button" onClick={() => setToolsOpen(value => !value)} aria-expanded={toolsOpen} aria-controls={toolsOpen ? "mobile-tool-directory" : undefined} className="flex min-h-11 w-full items-center justify-between rounded-xl border border-border px-3 text-sm font-semibold"><span>All tools</span><ChevronDown size={16} className={toolsOpen ? 'rotate-180' : ''} /></button>
              {toolsOpen && <div id="mobile-tool-directory" className="mt-3 space-y-4 rounded-2xl border border-border/70 bg-card p-3">
                <label className="block"><span className="sr-only">Find a tool</span><input type="search" value={toolQuery} onChange={event => setToolQuery(event.target.value)} placeholder="Find a tool…" className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base" /></label>
                <FinderGuide groups={menuGroups} query={toolQuery} onNavigate={closeMobileNavigation} />
                {menuGroups.map(group => (
                  <section key={group.section}>
                    <p className="mb-1 px-1 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{group.section}</p>
                    <div className="grid gap-1 sm:grid-cols-2">{group.items.map(item => <ToolLink key={item.path} item={item} active={isActive(item.path)} onNavigate={closeMobileNavigation} />)}</div>
                  </section>
                ))}
              </div>}
              <div role="group" className="mt-4 grid grid-cols-2 gap-2" aria-label="Account navigation">
                <Link to="/settings" onClick={closeMobileNavigation} aria-current={isActive('/settings') ? 'page' : undefined} className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium"><Settings size={16} aria-hidden="true" />Settings</Link>
                <Link to="/profile" onClick={closeMobileNavigation} aria-current={isActive('/profile') ? 'page' : undefined} className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium"><User size={16} aria-hidden="true" />Profile</Link>
              </div>
              <div className="mt-4">
                <button type="button" onClick={handleSignOut} disabled={signingOut}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-medium text-foreground disabled:opacity-50">
                  <LogOut size={16} aria-hidden="true" />{signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            </div>
          </nav>
        )}
      </header>
      {signOutError && <p role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-3 text-center text-sm text-destructive">{signOutError}</p>}

      {eyraEntryUnavailable && <div role="status" className="flex flex-wrap items-center justify-center gap-3 border-b border-border bg-card px-4 py-3 text-sm"><span>EYRA unavailable. Your workspace is still accessible.</span><Link to="/search" className="font-semibold text-primary underline">Explore research</Link><button type="button" onClick={() => setEyraEntryUnavailable(false)} aria-label="Dismiss EYRA availability message" className="min-h-11 rounded-lg border border-border px-3">Dismiss</button></div>}
      <main id="main-content" tabIndex={-1} className="premium-main relative z-10 min-h-[calc(100dvh-4.75rem)] pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-0"><WorkspaceBreadcrumbs /><Outlet /></main>
      <GlobalCommandCenter open={commandOpen} aiAvailable={aiAvailable} onClose={selectedDestination => {
        setCommandOpen(false);
        if (selectedDestination) {
          setMobileOpen(false);
          setToolsOpen(false);
        }
      }} />
      <EyraCommandCenter open={eyraOpen} onClose={() => setEyraOpen(false)} resourceContext={eyraResourceContext} />

      <nav className="premium-mobile-nav fixed inset-x-0 bottom-0 z-50 border-t border-border/80 bg-background/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 backdrop-blur-xl lg:hidden" aria-label="Primary mobile navigation">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-end">
          {MOBILE_PRIMARY_NAV.slice(0, 2).map(item => {
            const Icon = item.icon; const active = primaryActive(item);
            return <Link key={item.path} to={item.path} onClick={closeMobileNavigation} aria-current={active ? 'page' : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium ${active ? 'text-primary' : 'text-muted-foreground'}`}><Icon size={18} aria-hidden="true" /><span>{item.label}</span></Link>;
          })}
          <button type="button" onClick={() => setEyraOpen(true)} disabled={!aiAvailable} className="-mt-6 flex min-h-12 flex-col items-center gap-1 rounded-xl text-[10px] font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-45" aria-label={aiAvailable ? 'Ask EYRA' : 'EYRA unavailable'}>
            <EyraOrb className="h-12 w-12 rounded-2xl" decorative={false} /><span>EYRA</span>
          </button>
          {MOBILE_PRIMARY_NAV.slice(2).map(item => {
            const Icon = item.icon; const active = primaryActive(item);
            return <Link key={item.path} to={item.path} onClick={closeMobileNavigation} aria-current={active ? 'page' : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium ${active ? 'text-primary' : 'text-muted-foreground'}`}><Icon size={18} aria-hidden="true" /><span>{item.label}</span></Link>;
          })}
        </div>
      </nav>
    </div>
  );
}
