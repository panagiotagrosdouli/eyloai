import { lazy, Suspense, useEffect, useState } from 'react';
import RouteErrorBoundary from '@/components/system/RouteErrorBoundary';
import { Analytics } from '@vercel/analytics/react';
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import ScrollToTop from './components/ScrollToTop';
import BrandLogo, { EyraOrb } from '@/components/brand/BrandLogo';
import { WorkspaceNavigationProvider } from '@/components/layout/WorkspaceNavigationProvider';
import ProtectedRoute from '@/components/ProtectedRoute';
import PrimaryHostAuth from '@/components/system/PrimaryHostAuth';
import { redactAnalyticsEvent } from '@/lib/product-analytics';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import AuthCallback from '@/pages/AuthCallback';

// Auth routes are eager so login and recovery render without waiting for a route chunk. Workspace surfaces remain lazy.
const Landing = lazy(() => import('@/pages/Landing'));
const GettingStarted = lazy(() => import('@/pages/GettingStarted'));
const Contact = lazy(() => import('@/pages/Contact'));
const CompanyPage = lazy(() => import('@/pages/CompanyPage'));
const PublicDiscovery = lazy(() => import('@/pages/PublicDiscovery'));
const PublicResearchers = lazy(() => import('@/pages/PublicResearchers'));
const AppLayout = lazy(() => import('@/components/layout/AppLayout'));
const PlanGate = lazy(() => import('@/components/billing/PlanGate'));
const CapabilityGate = lazy(() => import('@/components/system/CapabilityGate'));
const PageNotFound = lazy(() => import('./lib/PageNotFound'));
const Home = lazy(() => import('@/pages/Home'));
const Library = lazy(() => import('@/pages/Library'));
const EyloFiles = lazy(() => import('@/pages/EyloFiles'));
const SharedDocuments = lazy(() => import('@/pages/SharedDocuments'));
const EvidenceStance = lazy(() => import('@/pages/EvidenceStance'));
const PdfReader = lazy(() => import('@/pages/PdfReader'));
const DocumentEditor = lazy(() => import('@/pages/DocumentEditor'));
const Notes = lazy(() => import('@/pages/Notes'));
const TimeTracker = lazy(() => import('@/pages/TimeTracker'));
const QuizGenerator = lazy(() => import('@/pages/QuizGenerator'));
const Learn = lazy(() => import('@/pages/Learn'));
const Life = lazy(() => import('@/pages/Life'));
const LifeGoals = lazy(() => import('@/pages/LifeGoals'));
const StudyPlanner = lazy(() => import('@/pages/StudyPlanner'));
const Habits = lazy(() => import('@/pages/Habits'));
const Flashcards = lazy(() => import('@/pages/Flashcards'));
const Calendar = lazy(() => import('@/pages/Calendar'));
const UniversalSearch = lazy(() => import('@/pages/UniversalSearch'));
const WorkspaceSearch = lazy(() => import('@/pages/WorkspaceSearch'));
const ActivityHistory = lazy(() => import('@/pages/ActivityHistory'));
const ResearchGaps = lazy(() => import('@/pages/ResearchGaps'));
const ResearchJourney = lazy(() => import('@/pages/ResearchJourney'));
const LiteratureReview = lazy(() => import('@/pages/LiteratureReview'));
const Projects = lazy(() => import('@/pages/Projects'));
const ProjectDetail = lazy(() => import('@/pages/ProjectDetail'));
const ProductTools = lazy(() => import('@/pages/ProductTools'));
const TaskAutomations = lazy(() => import('@/pages/TaskAutomations'));
const ProductWorkbench = lazy(() => import('@/pages/ProductWorkbench'));
const CollaborationTools = lazy(() => import('@/pages/CollaborationTools'));
const OfflineWorkspace = lazy(() => import('@/pages/OfflineWorkspace'));
const Spreadsheet = lazy(() => import('@/components/products/PersonalTools').then(module => ({default:module.Spreadsheet})));
const ResearchBudget = lazy(() => import('@/pages/ResearchBudget'));
const ThesisStudio = lazy(() => import('@/pages/ThesisStudio'));
const ProjectResearchRecords = lazy(() => import('@/pages/ProjectResearchRecords'));
const ProjectDecisions = lazy(() => import('@/pages/ProjectDecisions'));
const Researchers = lazy(() => import('@/pages/Researchers'));
const PublicCareers = lazy(() => import('@/pages/PublicCareers'));
const Careers = lazy(() => import('@/pages/Careers'));
const CvBuilder = lazy(() => import('@/pages/CvBuilder'));
const Opportunities = lazy(() => import('@/pages/Opportunities'));
const History = lazy(() => import('@/pages/History'));
const Profile = lazy(() => import('@/pages/Profile'));
const Challenges = lazy(() => import('@/pages/Challenges'));
const FutureSimulator = lazy(() => import('@/pages/FutureSimulator'));
const FutureMe = lazy(() => import('@/pages/FutureMe'));
const ResearchBattlefield = lazy(() => import('@/pages/ResearchBattlefield'));
const DreamTeam = lazy(() => import('@/pages/DreamTeam'));
const ImpactPredictor = lazy(() => import('@/pages/ImpactPredictor'));
const PublicPlans = lazy(() => import('@/components/marketing/PublicPlans'));
const Pricing = lazy(() => import('@/pages/Pricing'));
const Meetings = lazy(() => import('@/pages/Meetings'));
const OpportunityRadar = lazy(() => import('@/pages/OpportunityRadar'));
const ExecutiveBriefing = lazy(() => import('@/pages/ExecutiveBriefing'));
const ForYou = lazy(() => import('@/pages/ForYou'));
const IdeaVault = lazy(() => import('@/pages/IdeaVault'));
const Settings = lazy(() => import('@/pages/Settings'));
const AccountDeletion = lazy(() => import('@/pages/AccountDeletion'));
const Notifications = lazy(() => import('@/pages/Notifications'));
const VoiceAssistant = lazy(() => import('@/pages/VoiceAssistant'));
const PitchDeckBuilder = lazy(() => import('@/pages/PitchDeckBuilder'));
const GrantBuilder = lazy(() => import('@/pages/GrantBuilder'));
const InstitutionAdmin = lazy(() => import('@/pages/InstitutionAdmin'));
const ResearchDataLab = lazy(() => import('@/pages/ResearchDataLab'));
const MasterDevelopmentRoadmap = lazy(() => import('@/pages/MasterDevelopmentRoadmap'));
const ResearchKnowledgeGraph = lazy(() => import('@/pages/ResearchKnowledgeGraph'));
const ResearchCanvas = lazy(() => import('@/pages/ResearchCanvas'));

const AiTool = ({ minimum, children }) => (
  <CapabilityGate capability="ai">
    {minimum ? <PlanGate minimum={minimum}>{children}</PlanGate> : children}
  </CapabilityGate>
);

function PageLoader() {
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(true), 10000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="eylo-page-loader" aria-busy="true">
      <div className="eylo-page-loader-card">
        <div className="eylo-page-loader-brand-row">
          <BrandLogo brand="eylo" size="compact" priority />
          <span className="eylo-page-loader-divider" aria-hidden="true" />
          <div className="eylo-page-loader-eyra">
            <EyraOrb className="h-9 w-9" />
            <span>
              <strong>EYRA</strong>
              <small>intelligence layer</small>
            </span>
          </div>
        </div>
        <div className="eylo-page-loader-orb" aria-hidden="true">
          <div className="eylo-page-loader-orb-core motion-safe:animate-spin" />
        </div>
        <p role="status" aria-live="polite">
          {delayed
            ? 'This page is taking longer than usual. Check your connection.'
            : 'Loading your workspace…'}
        </p>
        {delayed && (
          <button type="button" className="eylo-action" onClick={() => window.location.reload()}>
            Reload page
          </button>
        )}
      </div>
    </div>
  );
}

// Public pages remain available to visitors; authenticated visitors stay in EYLO's
// workspace instead of being sent back to the public marketing experience.
const PublicEntry = ({ children, workspacePath = '/home' }) => {
  const { status, initializeAuth } = useAuth();
  const { search } = useLocation();
  useEffect(() => {
    if (status === 'idle') void initializeAuth();
  }, [initializeAuth, status]);
  if (status === 'authenticated') return <Navigate to={{ pathname: workspacePath, search }} replace />;
  return children;
};

const AuthenticatedApp = () => {
  return (
    <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/auth/callback" element={<AuthCallback />} />

      <Route path="/account-deletion" element={<AccountDeletion />} />
      <Route path="/offline" element={<OfflineWorkspace />} />
        <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/home" element={<Home />} />
          <Route path="/workspace/careers" element={<Careers />} />
          <Route path="/cv-builder" element={<CvBuilder />} />
          <Route path="/workspace/literature-search" element={<Home searchOnly />} />
          <Route path="/library" element={<Library />} />
          <Route path="/files" element={<EyloFiles />} />
          <Route path="/shared" element={<SharedDocuments />} />
          <Route path="/shared/:id" element={<SharedDocuments />} />
          <Route path="/evidence-check" element={<EvidenceStance />} />
          <Route path="/pdf" element={<PdfReader />} />
          <Route path="/documents/new" element={<DocumentEditor />} />
          <Route path="/documents/:id" element={<DocumentEditor />} />
          <Route path="/notes" element={<Notes />} />
          <Route path="/time-tracker" element={<TimeTracker />} />
          <Route path="/quiz-generator" element={<QuizGenerator />} />
          <Route path="/learn" element={<Learn />} />
          <Route path="/life" element={<Life />} />
          <Route path="/tasks" element={<Navigate to="/life" replace />} />
          <Route path="/documents" element={<Navigate to="/documents/new" replace />} />
          <Route path="/study" element={<Navigate to="/study-planner" replace />} />
          <Route path="/eyra" element={<Navigate to="/home?eyra=open" replace />} />
          <Route path="/life/goals" element={<LifeGoals />} />
          <Route path="/study-planner" element={<StudyPlanner />} />
          <Route path="/habits" element={<Habits />} />
          <Route path="/flashcards" element={<Flashcards />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/workspace/search" element={<WorkspaceSearch />} />
          <Route path="/activity" element={<ActivityHistory />} />
          <Route path="/research-gaps" element={<ResearchGaps />} />
              <Route path="/research-journey" element={<ResearchJourney />} />
          <Route path="/literature-review" element={<LiteratureReview />} />
          <Route path="/research-canvas" element={<ResearchCanvas />} />
          <Route path="/labs/data" element={<ResearchDataLab />} />
          <Route path="/roadmap" element={<MasterDevelopmentRoadmap />} />
          <Route path="/knowledge-graph" element={<ResearchKnowledgeGraph />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/automations" element={<TaskAutomations />} />
          <Route path="/tools" element={<ProductTools />} />
          <Route path="/tools/:tool" element={<ProductTools />} />
          <Route path="/collaboration/:tool" element={<CollaborationTools />} />
          <Route path="/projects/:id/workbench/:tool" element={<ProductWorkbench />} />
          <Route path="/projects/:id/spreadsheet" element={<Spreadsheet />} />
          <Route path="/projects/:id/budget" element={<ResearchBudget />} />
          <Route path="/projects/:id/thesis" element={<ThesisStudio />} />
          <Route path="/projects/:id/research/:workspace" element={<ProjectResearchRecords />} />
          <Route path="/projects/:id/decisions" element={<ProjectDecisions />} />
          <Route path="/projects/:id" element={<ProjectDetail />} />
          <Route path="/researchers" element={<Researchers />} />
          <Route path="/opportunities" element={<Opportunities />} />
          <Route path="/history" element={<History />} />
          <Route path="/challenges" element={<Challenges />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/labs/scenario" element={<AiTool minimum="pro"><FutureSimulator /></AiTool>} />
          <Route path="/labs/professional-path" element={<FutureMe />} />
          {/* The landscape first retrieves real OpenAlex/funding records and
              can render them even when optional EYRA synthesis is offline. */}
          <Route path="/labs/research-landscape" element={<PlanGate minimum="pro"><ResearchBattlefield /></PlanGate>} />
          <Route path="/labs/team" element={<AiTool minimum="pro"><DreamTeam /></AiTool>} />
          <Route path="/labs/impact" element={<AiTool minimum="pro"><ImpactPredictor /></AiTool>} />
          <Route path="/future" element={<Navigate to="/labs/scenario" replace />} />
          <Route path="/futureme" element={<Navigate to="/labs/professional-path" replace />} />
          <Route path="/battlefield" element={<Navigate to="/labs/research-landscape" replace />} />
          <Route path="/dreamteam" element={<Navigate to="/labs/team" replace />} />
          <Route path="/impact" element={<Navigate to="/labs/impact" replace />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/meetings" element={<Meetings />} />
          <Route path="/radar" element={<PlanGate minimum="pro"><OpportunityRadar /></PlanGate>} />
          {/* Executive Briefing has a verified records-only fallback when AI is
              unavailable, so do not hide the useful workspace surface behind
              the AI capability gate. The plan gate still controls access. */}
          <Route path="/briefing" element={<PlanGate minimum="pro"><ExecutiveBriefing /></PlanGate>} />
          <Route path="/foryou" element={<ForYou />} />
          <Route path="/ideas" element={<IdeaVault />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/labs/voice" element={<AiTool minimum="pro"><VoiceAssistant /></AiTool>} />
          <Route path="/voice" element={<Navigate to="/labs/voice" replace />} />
          <Route path="/pitchdeck" element={<AiTool minimum="pro"><PitchDeckBuilder /></AiTool>} />
          <Route path="/grant-builder" element={<AiTool minimum="pro"><GrantBuilder /></AiTool>} />
          <Route path="/institution" element={<CapabilityGate capability="institution_analytics"><InstitutionAdmin /></CapabilityGate>} />
        </Route>
      </Route>

      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </Suspense>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router basename={import.meta.env.BASE_URL === '/eyloai/' ? '/eyloai' : '/'}>
          <WorkspaceNavigationProvider>
          <ScrollToTop />
          <RouteErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <PrimaryHostAuth>
            <Routes>
              <Route path="/" element={<PublicEntry><Landing /></PublicEntry>} />
              <Route path="/start" element={<GettingStarted />} />
              <Route path="/plans" element={<PublicPlans standalone />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/company" element={<CompanyPage />} />
              <Route path="/company/:section" element={<CompanyPage />} />
              {/* EYLO's three public academic entry points work without an AI login. */}
              <Route path="/search" element={<PublicDiscovery />} />
              <Route path="/discover" element={<PublicEntry workspacePath="/search"><PublicDiscovery /></PublicEntry>} />
              <Route path="/canvas" element={<PublicEntry workspacePath="/research-canvas"><ResearchCanvas guest /></PublicEntry>} />
              <Route path="/academics" element={<PublicResearchers />} />
              <Route path="/find-phd" element={<Navigate to="/careers?q=PhD" replace />} />
              <Route path="/find-researchers" element={<PublicResearchers />} />
              <Route path="/careers" element={<PublicEntry workspacePath="/workspace/careers"><PublicCareers /></PublicEntry>} />
              {/* Authentication pages stay reachable even if session bootstrap fails. */}
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/*" element={<AuthenticatedApp />} />
            </Routes>
            </PrimaryHostAuth>
          </Suspense>
          </RouteErrorBoundary>
          </WorkspaceNavigationProvider>
        </Router>
        {['preview', 'production'].includes(import.meta.env.VERCEL_ENV) && <Analytics beforeSend={redactAnalyticsEvent} />}
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
