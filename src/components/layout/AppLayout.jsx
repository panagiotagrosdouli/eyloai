import React, { useEffect, useRef, useState } from 'react';
import './premium-workspace.css';
import './evidence-thread.css';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, Award, BarChart3, BookOpen, Brain, Briefcase, CalendarDays, Clock3, File, FileEdit, FilePlus2, Flame, FolderOpen, GitBranch, GraduationCap, History,
  Home, LayoutDashboard, LayoutGrid, Lightbulb, ListTodo, LogOut, Menu, Mic, NotebookPen, Presentation, Layers3, ClipboardCheck,
  Rocket, Search, Settings, Sparkles, Target, Trophy, User, Users,
  Video, X, Zap,
} from 'lucide-react';
import EyraCommandCenter from '@/components/eyra/EyraCommandCenter';
import GlobalCommandCenter from '@/components/layout/GlobalCommandCenter';
import WorkspaceBreadcrumbs from '@/components/layout/WorkspaceBreadcrumbs';
import EvidenceThreadBar from '@/components/layout/EvidenceThreadBar';
import BrandLogo, { EyraOrb } from '@/components/brand/BrandLogo';
import NotificationsBell from '@/components/monitoring/NotificationsBell';
import ServiceStatus from '@/components/system/ServiceStatus';
import ThemeToggle from '@/components/marketing/ThemeToggle';
import { useCapabilities } from '@/lib/capabilities';
import { trackActivatedReturn } from '@/lib/product-analytics';
import { useAuth } from '@/lib/AuthContext';
import { DIRECTORY, toolHref } from '@/lib/product-directory.mjs';
import { useInterfaceLocale } from '@/hooks/useInterfaceLocale';

// One plain name per place, identical on desktop and phone, in every language.
const PRIMARY_NAV = [
  { label: 'Home', path: '/home', icon: Home },
  { label: 'Search', path: '/search', icon: Search },
  { label: 'Projects', path: '/projects', icon: FolderOpen },
  { label: 'Library', path: '/library', icon: BookOpen },
  { label: 'Learn', path: '/learn', icon: GraduationCap },
];

// Keep the five-slot phone bar stable, including the central EYRA action.
// Learning remains directly accessible in the mobile navigation menu.
const MOBILE_PRIMARY_NAV = PRIMARY_NAV.filter(item => item.path !== '/learn');
const SIDEBAR_WORKSPACE_NAV = [
  { label: 'Notes', path: '/notes', icon: NotebookPen },
  { label: 'Files', path: '/files', icon: File },
  { label: 'Tasks', path: '/life', icon: ListTodo },
  { label: 'Calendar', path: '/calendar', icon: CalendarDays },
  { label: 'History', path: '/history', icon: History },
];
const ALL_TOOLS_NAV = { label: 'All tools', path: '/tools', icon: LayoutGrid };
const ACCOUNT_NAV = [
  { label: 'Settings', path: '/settings', icon: Settings },
  { label: 'Profile', path: '/profile', icon: User },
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
function SidebarLink({ item, active }) {
  const Icon = item.icon;
  const { t } = useInterfaceLocale();
  return (
    <Link to={item.path} title={t(item.label)} aria-current={active ? 'page' : undefined} className="premium-sidebar-link">
      <Icon size={22} aria-hidden="true" /><span className="premium-sidebar-label">{t(item.label)}</span>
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
  const { signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [eyraOpen, setEyraOpen] = useState(false);
  const [eyraEntryUnavailable, setEyraEntryUnavailable] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobilePanelRef = useRef(null);
  const mobileToggleRef = useRef(null);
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

  const closeMobileNavigation = () => setMobileOpen(false);
  const isWorkspaceHome = location.pathname === '/home';
  const isActive = path => location.pathname === path || (path !== '/life' && location.pathname.startsWith(`${path}/`));
  const toolsActive = isActive('/tools');
  const primaryActive = item => isActive(item.path) || (item.path === '/projects' && isActive('/workspace/search'));
  const currentDestination = [...PRIMARY_NAV, ...SIDEBAR_WORKSPACE_NAV, ...ALL_TOOLS]
    .filter(item => isActive(item.path))
    .sort((a, b) => b.path.length - a.path.length)[0];

  useEffect(() => { trackActivatedReturn(); }, []);

  useEffect(() => {
    const closeWithKeyboard = event => {
      if (event.key === 'Escape' && !event.defaultPrevented && !commandOpen && !eyraOpen && mobileOpen) {
        mobileToggleRef.current?.focus();
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', closeWithKeyboard);
    return () => document.removeEventListener('keydown', closeWithKeyboard);
  }, [commandOpen, eyraOpen, mobileOpen]);

  // Do not keep a hidden mobile disclosure open when crossing the desktop breakpoint.
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const resetNavigation = () => {
      setMobileOpen(false);
    };
    desktop.addEventListener('change', resetNavigation);
    return () => desktop.removeEventListener('change', resetNavigation);
  }, []);

  useEffect(() => {
    // Keep the mobile search opener mounted until a destination is selected.
    if (eyraOpen) {
      setMobileOpen(false);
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
    setMobileOpen(false);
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
              <button type="button" className="premium-sidebar-toggle" aria-label={sidebarCollapsed ? 'Expand workspace sidebar' : 'Collapse workspace sidebar'} aria-expanded={!sidebarCollapsed} onClick={() => { setSidebarCollapsed(value => !value); }}><Menu size={22} aria-hidden="true" /></button>
            </div>
            <button type="button" onClick={() => setEyraOpen(true)} disabled={!aiAvailable} title={aiAvailable ? 'Ask EYRA' : 'EYRA unavailable'} aria-label={aiAvailable ? 'Ask EYRA' : 'EYRA unavailable'} className="premium-sidebar-link premium-sidebar-eyra">
              <Sparkles size={22} aria-hidden="true" /><span className="premium-sidebar-label">{t('Ask EYRA')}</span>
            </button>
            {PRIMARY_NAV.map(item => <SidebarLink key={item.path} item={item} active={isActive(item.path)} />)}
            <div className="premium-sidebar-caption"><span className="premium-sidebar-label">{t('My tools')}</span></div>
            {SIDEBAR_WORKSPACE_NAV.map(item => <SidebarLink key={item.path} item={item} active={isActive(item.path)} />)}
            <SidebarLink item={ALL_TOOLS_NAV} active={toolsActive} />
            <div className="premium-sidebar-footer">
              {ACCOUNT_NAV.map(item => <SidebarLink key={item.path} item={item} active={isActive(item.path)} />)}
            </div>
          </nav>
      <header className="eylo-workspace-header sticky top-0 z-50 border-b border-border/70 bg-card/95 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex h-[4.75rem] max-w-[1440px] items-center gap-2 px-4 sm:px-6 lg:px-4 xl:gap-3 xl:px-10">
          <Link to="/home" aria-label="EYLO workspace home" className="base44-topbar-logo mr-1 flex shrink-0 items-center xl:mr-3">
            <BrandLogo brand="eylo" size="nav" priority />
          </Link>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground lg:hidden sm:text-base" aria-current="page">
            {t(currentDestination?.label || 'Research workspace')}
          </span>



          <div className="premium-topbar-title base44-legacy-title hidden min-w-0 flex-1 lg:block"><span className="premium-topbar-kicker">EYLO / WORKSPACE</span><span className="premium-topbar-heading">{t(currentDestination?.label || 'Research workspace')}</span></div>
          <div className="ml-auto hidden shrink-0 items-center gap-1 md:flex xl:gap-2">
            <button type="button" onClick={() => setCommandOpen(true)} aria-label="Search everything" aria-haspopup="dialog" data-eylo-command-trigger title="Search everything (Ctrl/Cmd+K)" className="premium-global-search hidden min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary lg:inline-flex"><Search size={17} aria-hidden="true" /><span className="premium-search-label">Search anything</span><kbd className="premium-search-key" aria-hidden="true">⌘/Ctrl K</kbd></button>
            <ThemeToggle variant="workspace" />
            <NotificationsBell />
            <button type="button" onClick={() => setEyraOpen(true)} disabled={!aiAvailable} title={aiAvailable ? 'Ask EYRA' : 'EYRA is unavailable on this deployment'} aria-label={aiAvailable ? 'Ask EYRA' : 'EYRA unavailable'}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-primary px-2 xl:px-4 lg:hidden text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-45">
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
            className="eylo-menu-button inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-border px-3 text-base font-semibold text-foreground hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary lg:hidden">
            {mobileOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}<span>{t(mobileOpen ? 'Close' : 'Menu')}</span>
          </button>
        </div>

        {mobileOpen && (
          <nav aria-label="Expanded mobile workspace navigation" ref={mobilePanelRef} id="mobile-navigation-panel" onKeyDown={event => { if (event.key === 'Escape' && !event.defaultPrevented && !commandOpen && !eyraOpen) { event.preventDefault(); closeMobileNavigation(); mobileToggleRef.current?.focus(); } }} className="max-h-[max(0px,calc(100dvh-4.75rem-6rem-env(safe-area-inset-bottom,0px)))] overflow-y-auto overscroll-contain border-t border-border bg-background px-4 py-4 lg:hidden">
            <div className="mx-auto max-w-xl">
              <ul className="grid gap-2">
                {[...PRIMARY_NAV, ...SIDEBAR_WORKSPACE_NAV, ALL_TOOLS_NAV, ...ACCOUNT_NAV].map(item => {
                  const Icon = item.icon;
                  const active = isActive(item.path);
                  return <li key={item.path}><Link to={item.path} onClick={closeMobileNavigation} aria-current={active ? 'page' : undefined} className={`flex min-h-14 items-center gap-4 rounded-xl border px-4 text-lg font-semibold ${active ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-foreground'}`}><Icon size={24} className="shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{t(item.label)}</span></Link></li>;
                })}
              </ul>
              <button type="button" onClick={() => setCommandOpen(true)} aria-haspopup="dialog" className="mt-2 flex min-h-14 w-full items-center gap-4 rounded-xl border border-border bg-card px-4 text-lg font-semibold text-foreground"><Search size={24} aria-hidden="true" />{t('Search everything')}</button>
              <div className="my-4 flex items-center justify-end gap-3"><ThemeToggle variant="workspace" /><ServiceStatus /></div>
              <button type="button" onClick={handleSignOut} disabled={signingOut}
                className="flex min-h-14 w-full items-center justify-center gap-3 rounded-xl border border-border text-lg font-semibold text-foreground disabled:opacity-50">
                <LogOut size={22} aria-hidden="true" />{t(signingOut ? 'Signing out…' : 'Sign out')}
              </button>
            </div>
          </nav>
        )}
      </header>
      {signOutError && <p role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-3 text-center text-sm text-destructive">{signOutError}</p>}

      {eyraEntryUnavailable && <div role="status" className="flex flex-wrap items-center justify-center gap-3 border-b border-border bg-card px-4 py-3 text-sm"><span>EYRA unavailable. Your workspace is still accessible.</span><Link to="/search" className="font-semibold text-primary underline">Explore research</Link><button type="button" onClick={() => setEyraEntryUnavailable(false)} aria-label="Dismiss EYRA availability message" className="min-h-11 rounded-lg border border-border px-3">Dismiss</button></div>}
      <main id="main-content" tabIndex={-1} className="premium-main relative z-10 min-h-[calc(100dvh-4.75rem)] pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-0"><WorkspaceBreadcrumbs /><EvidenceThreadBar /><Outlet /></main>
      <GlobalCommandCenter open={commandOpen} aiAvailable={aiAvailable} onClose={selectedDestination => {
        setCommandOpen(false);
        if (selectedDestination) {
          setMobileOpen(false);
        }
      }} />
      <EyraCommandCenter open={eyraOpen} onClose={() => setEyraOpen(false)} resourceContext={eyraResourceContext} />

      <nav className="premium-mobile-nav fixed inset-x-0 bottom-0 z-50 border-t border-border/80 bg-background/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 backdrop-blur-xl lg:hidden" aria-label="Primary mobile navigation">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-end">
          {MOBILE_PRIMARY_NAV.slice(0, 2).map(item => {
            const Icon = item.icon; const active = primaryActive(item);
            return <Link key={item.path} to={item.path} onClick={closeMobileNavigation} aria-current={active ? 'page' : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[13px] font-semibold ${active ? 'text-primary' : 'text-muted-foreground'}`}><Icon size={23} aria-hidden="true" /><span>{t(item.label)}</span></Link>;
          })}
          <button type="button" onClick={() => setEyraOpen(true)} disabled={!aiAvailable} className="-mt-6 flex min-h-12 flex-col items-center gap-1 rounded-xl text-[13px] font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-45" aria-label={aiAvailable ? 'Ask EYRA' : 'EYRA unavailable'}>
            <EyraOrb className="h-12 w-12 rounded-2xl" decorative={false} /><span>EYRA</span>
          </button>
          {MOBILE_PRIMARY_NAV.slice(2).map(item => {
            const Icon = item.icon; const active = primaryActive(item);
            return <Link key={item.path} to={item.path} onClick={closeMobileNavigation} aria-current={active ? 'page' : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[13px] font-semibold ${active ? 'text-primary' : 'text-muted-foreground'}`}><Icon size={23} aria-hidden="true" /><span>{t(item.label)}</span></Link>;
          })}
        </div>
      </nav>
    </div>
  );
}
