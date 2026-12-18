import { PRODUCT_TOOLS } from './product-registry.mjs';

// Product names include embedded features. A match opens their host workspace.
export const PRODUCT_DESTINATIONS = [
  [1, 'EYLO Life', 'life-tasks'],
  [2, 'EYLO Calendar', 'calendar'],
  [3, 'EYLO Notes', 'notes'],
  [4, 'EYLO Spaces', 'spaces'],
  [5, 'EYLO Memory', 'memory'],
  [6, 'EYLO Notifications', 'notifications'],
  [7, 'EYLO Personal Dashboard', 'home'],
  [8, 'EYLO Learn', 'learn'],
  [9, 'EYLO Study Planner', 'study-planner'],
  [10, 'EYLO Flashcards', 'flashcards'],
  [11, 'EYLO Quiz Generator', 'quiz-generator'],
  [12, 'EYLO Skills', 'skills'],
  [13, 'EYLO Career', 'careers'],
  [14, 'EYLO CV Builder', 'cv-builder'],
  [15, 'EYLO Interview Simulator', 'interview'],
  [16, 'EYLO Files', 'files'],
  [17, 'EYLO Create', 'document-editor'],
  [18, 'EYLO Document Editor', 'document-editor'],
  [19, 'EYLO Presentations', 'pitch-deck'],
  [20, 'EYLO Spreadsheets', 'spreadsheets'],
  [21, 'EYLO Universal Search', 'workspace-search'],
  [22, 'EYLO Translate', 'translate'],
  [23, 'EYLO Knowledge Graph', 'knowledge-graph'],
  [24, 'EYLO Agent', 'eyra'],
  [25, 'EYLO Workflow Builder', 'workflows'],
  [26, 'EYLO Automations', 'meeting-workflows'],
  [27, 'EYLO Research Radar', 'opportunity-radar'],
  [28, 'EYLO Voice', 'voice-workspace'],
  [29, 'EYLO Smart Import', 'careers'],
  [30, 'EYLO AI Verification', 'evidence-ledger'],
  [31, 'EYLO Export Center', 'settings'],
  [32, 'EYLO Teams', 'teams'],
  [33, 'EYLO Meetings AI', 'meetings'],
  [34, 'EYLO Connect', 'connect'],
  [35, 'EYLO Community', 'community'],
  [36, 'EYLO Discover', 'research-discovery'],
  [37, 'EYLO Studio', 'studio'],
  [38, 'EYLO Activity History', 'activity'],
  [39, 'EYLO Admin Operations', 'admin'],
  [40, 'EYLO Feature Health', 'for-you'],
  [41, 'EYLO Auto-Save', 'notes'],
  [42, 'EYLO Self-Healing', 'self-healing'],
  [43, 'EYLO Offline', 'offline'],
  [44, 'EYLO Accessibility', 'home'],
  [45, 'EYLO Onboarding', 'home'],
  [46, 'EYLO Feedback', 'feedback'],
  [47, 'EYLO AI Workspace Command Center', 'eyra'],
  [48, 'Evidence Ledger', 'evidence-ledger'],
  [49, 'Research Reproducibility Studio', 'reproducibility'],
  [50, 'Research Collaboration Matcher', 'researchers'],
  [51, 'Academic Writing Assistant', 'evidence-ledger'],
  [52, 'Methodology Coach', 'methodology'],
  [53, 'Peer Review Workspace', 'peer-review'],
  [54, 'Project Intelligence', 'project-intelligence'],
  [55, 'Knowledge Timeline', 'project-timeline'],
  [56, 'Decision Workspace', 'decisions'],
  [57, 'Research-to-Product Studio', 'project-overview'],
  [58, 'Research Intelligence', 'research-discovery'],
  [59, 'Thesis Studio', 'thesis-studio'],
  [60, 'Experiment Lab', 'experiments'],
  [61, 'Business Intelligence', 'business'],
  [62, 'Literature Review Studio', 'literature-review'],
  [63, 'Citation Network', 'knowledge-graph'],
  [64, 'Research Ethics', 'ethics'],
  [65, 'Scientific Figures', 'data-lab'],
  [66, 'Research Journal', 'journal'],
  [67, 'Academic Supervisor', 'researchers'],
  [68, 'Conference Hub', 'conferences'],
  [69, 'Publication Tracker', 'publications'],
  [70, 'Research Budget', 'research-budget'],
  [71, 'Smart Forms', 'forms'],
  [72, 'Survey Analytics', 'data-lab'],
  [73, 'Data Catalog', 'data-lab'],
  [74, 'Project Templates', 'projects'],
  [75, 'Time Tracker', 'time-tracker'],
  [76, 'API & Developer Hub', 'developer'],
  [77, 'Institutional Portal', 'institution'],
];
const aliases = new Map();
for (const [, name, slug] of PRODUCT_DESTINATIONS) {
  aliases.set(slug, [...(aliases.get(slug) || []), name]);
}
export const productNames = slug => aliases.get(slug) || [];

export const PROJECT_DESTINATIONS = [
  ['thesis-studio', 'Organize my thesis', 'Plan chapters and link notes in Thesis Studio.', '/thesis', 'διπλωματική διατριβή'],
  ['evidence-ledger', 'Evidence Ledger', 'Compare saved sources, review claims and draft a proposal.', '?tab=evidence', 'τεκμήρια πηγές επιστημονική συγγραφή'],
  ['reproducibility', 'Research Reproducibility Studio', 'Review the methods and supporting records for a project.', '?tab=reproducibility', 'αναπαραγωγιμότητα'],
  ['experiments', 'Experiment Lab', 'Record hypotheses, methods, results and limitations.', '/research/experiments', 'πείραμα πειράματα υπόθεση'],
  ['journal', 'Research Journal', 'Keep dated observations and next steps.', '/research/journal', 'ερευνητικό ημερολόγιο'],
  ['publications', 'Publication Tracker', 'Track manuscripts, journal submissions and decisions.', '/research/publications', 'δημοσιεύσεις υποβολές'],
  ['decisions', 'Decision Workspace', 'Record options, evidence and project decisions.', '/decisions', 'αποφάσεις'],
  ['research-budget', 'Research Budget', 'Plan project costs by category.', '/budget', 'προϋπολογισμός'],
  ['project-timeline', 'Knowledge Timeline', 'Review milestones, meetings and project history.', '?tab=timeline', 'χρονοδιάγραμμα'],
  ['project-intelligence', 'Project Intelligence', 'Open the project EYRA panel to review analysis.', '?tab=intelligence', 'ανάλυση έργου'],
  ['project-overview', 'Research-to-Product Studio', 'Open the project overview and explore product planning.', '?tab=overview', 'ανάπτυξη προϊόντος'],
].map(([slug, title, description, suffix, keywords]) => ({
  slug, title, description, suffix, keywords, kind: 'project', category: 'Research', href: '/tools/' + slug,
}));

export function projectDestination(slug, projectId) {
  const target = PROJECT_DESTINATIONS.find(item => item.slug === slug);
  if (!target || !projectId || typeof projectId !== 'string' || !/^[a-z0-9_-]+$/i.test(projectId)) return null;
  return '/projects/' + projectId + target.suffix;
}

const chooserPaths = new Set(PRODUCT_TOOLS
  .filter(tool => tool.kind === 'project' || tool.kind === 'personal-project')
  .map(tool => '/tools/' + tool.slug));

// Carry only a route identifier. All destinations still perform their own access checks.
export function contextualToolPath(path, pathname) {
  const id = /^\/projects\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:\/|$)/i.exec(pathname)?.[1];
  if (!id || !path) return path;
  const target = PROJECT_DESTINATIONS.find(item => item.href === path);
  if (target) return projectDestination(target.slug, id);
  if (chooserPaths.has(path) || ['/research-journey', '/library', '/research-gaps', '/literature-review', '/knowledge-graph'].includes(path)) {
    return path + '?project_id=' + id;
  }
  return path;
}
