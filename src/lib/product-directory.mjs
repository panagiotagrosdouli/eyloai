import { PRODUCT_TOOLS } from "./product-registry.mjs";

export const DIRECT_TOOLS = [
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
export const toolHref = item => item.href || (item.kind === 'offline' ? '/offline' : item.kind === 'collaboration' ? '/collaboration/' + item.slug : '/tools/' + item.slug);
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
export function matchesIntent(item, rawQuery) {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  const haystack = [item.title, item.description, item.category, item.slug, INTENT_ALIASES[item.slug] || ''].join(' ').toLowerCase();
  if (haystack.includes(query)) return true;
  const terms = query.replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter(term => term.length > 1 && !SEARCH_STOPWORDS.has(term));
  return terms.length > 0 && terms.every(term => haystack.includes(term));
}

export const DIRECTORY = [...DIRECT_TOOLS, ...PRODUCT_TOOLS.map(item => ({ ...item, category: toolCategory(item) }))];
export const CATEGORIES = ['All', 'Research', 'Workspace', 'Learning', 'Funding', 'Collaboration', 'Specialized tools'];

// The signed-in directory keeps every registered workflow. Public marketing
// exposes only established, customer-facing tools; Labs and plan/role-gated
// routes stay out of the public catalogue until they are explicitly reviewed.
export const PUBLIC_CATALOG_EXCLUSIONS = new Set([
  'activity', 'admin', 'business', 'data-lab', 'developer', 'executive-briefing',
  'feedback', 'grant-builder', 'history', 'impact-review', 'institution',
  'memory', 'notifications', 'offline', 'opportunity-radar', 'pitch-deck',
  'plans', 'professional-path', 'profile', 'research-landscape',
  'scenario-planner', 'self-healing', 'settings', 'team-planner',
  'voice-workspace',
]);

export const PUBLIC_DIRECTORY = DIRECTORY.filter((item) => {
  const href = "href" in item ? item.href : toolHref(item);
  return !PUBLIC_CATALOG_EXCLUSIONS.has(String(item.slug)) &&
    !String(href || '').startsWith('/labs/');
});

export const FEATURED_PRODUCT_SLUGS = [
  'research-discovery',
  'researchers',
  'literature-review',
  'projects',
  'library',
  'notes',
  'study-planner',
  'learn',
  'funding',
];

