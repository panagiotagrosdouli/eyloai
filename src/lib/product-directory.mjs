import { PROJECT_DESTINATIONS, productNames } from './product-destinations.mjs';
import { PRODUCT_TOOLS } from "./product-registry.mjs";

export const DIRECT_TOOLS = [
  { slug: 'research-canvas', title: 'Research Canvas', description: 'Move from a research question to evidence-linked papers and a draft.', href: '/research-canvas', category: 'Research' },
  { slug: 'research-journey', title: 'Research journey', description: 'Connect a question, saved evidence, review methods and thesis writing.', href: '/research-journey', category: 'Research' },
  ...PROJECT_DESTINATIONS,
  { slug: 'home', title: 'Personal dashboard', description: 'Return to your workspace and daily priorities.', href: '/home', category: 'Workspace' },
  { slug: 'eyra', title: 'Ask EYRA', description: 'Open your research assistant when available.', href: '/home?eyra=open', category: 'Research' },
  { slug: 'cv-builder', title: 'CV Builder', description: 'Prepare an academic CV for research roles.', href: '/cv-builder', category: 'Learning', keywords: 'βιογραφικό' },
  { slug: 'paper-summary', title: 'Understand a scientific paper', description: 'Open saved publications and request evidence-aware help from EYRA.', href: '/library', category: 'Research' },
  { slug: 'study-plan-goal', title: 'Make a study plan', description: 'Schedule courses, reading and exam preparation.', href: '/study-planner', category: 'Learning' },
  { slug: 'evidence-check', title: 'Does the evidence agree?', description: 'See which papers support or contradict a claim, with the sentence that shows it.', href: '/evidence-check', category: 'Research', keywords: 'consensus stance support contradict claim συμφωνούν αντικρούουν ισχυρισμός' },
  { slug: 'ask-pdf', title: 'Ask your PDFs', description: 'Question whole PDFs, pull out key points and compare studies, with every quote checked on its page.', href: '/pdf', category: 'Research', keywords: 'pdf chat ocr scan extract compare ανάγνωση σάρωση έγγραφο' },
  { slug: 'write-paper', title: 'Write a paper', description: 'Draft with citations from your Library and export to Word with a reference list.', href: '/documents/new?template=paper', category: 'Research', keywords: 'references bibliography manuscript άρθρο παραπομπές βιβλιογραφία εργασία' },
  { slug: 'shared-documents', title: 'Shared documents', description: 'Write with your connections, comment on passages and keep every version.', href: '/shared', category: 'Collaboration', keywords: 'coauthor collaborate comments realtime συνεργασία κοινόχρηστα σχόλια' },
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
const GREEK_ALIASES = Object.freeze({
  'research-discovery': 'έρευνα επιστημονικά άρθρα δημοσιεύσεις αναζήτηση βιβλιογραφίας',
  'paper-summary': 'περίληψη επιστημονικού άρθρου κατανόηση',
  'literature-review': 'βιβλιογραφική ανασκόπηση συστηματική ανασκόπηση βιβλιογραφία prisma',
  'research-gaps': 'ερευνητικό κενό ελλείψεις βιβλιογραφίας',
  'thesis-studio': 'διπλωματική πτυχιακή διδακτορική διατριβή',
  'data-lab': 'δεδομένα στατιστική ανάλυση csv',
  'grant-builder': 'αίτηση χρηματοδότησης ερευνητική πρόταση',
  funding: 'χρηματοδότηση υποτροφίες επιχορηγήσεις',
  'study-planner': 'πλάνο μελέτης διάβασμα εξετάσεις πρόγραμμα σπουδών',
  'study-plan-goal': 'πλάνο μελέτης πρόγραμμα διαβάσματος',
  projects: 'έργα ερευνητικά έργα πρότζεκτ',
  library: 'βιβλιοθήκη αποθηκευμένες πηγές δημοσιεύσεις',
  notes: 'σημειώσεις',
  'life-tasks': 'εργασίες προτεραιότητες υποχρεώσεις',
  calendar: 'ημερολόγιο προθεσμίες',
  files: 'αρχεία έγγραφα',
  flashcards: 'κάρτες επανάληψης απομνημόνευση',
  'workspace-search': 'αναζήτηση προσωπικού χώρου εργασίας',
  'researchers': 'ερευνητές συνεργάτες επιβλέποντες',
});
const SEARCH_STOPWORDS = new Set(['i','a','an','the','to','for','my','me','want','need','would','like','how','do','can','please','help','with','some','and','of','on','in','θελω','να','μου','για','το','τη','την','και','πως','που','ενα','μια','κανω','βρω']);

/** Shared accent-insensitive search for the directory and command center. */
export function normalizeNavigationText(value) {
  return typeof value === 'string'
    ? value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ')
    : '';
}

export function directorySearchText(item) {
  const slug = item?.slug;
  return [item?.title, item?.description, item?.category, slug, item?.keywords, ...productNames(slug),
    Object.hasOwn(INTENT_ALIASES, slug) ? INTENT_ALIASES[slug] : '',
    Object.hasOwn(GREEK_ALIASES, slug) ? GREEK_ALIASES[slug] : ''].filter(value => typeof value === 'string').join(' ');
}

/** cmdk's custom filter expects a score from 0 to 1. */
export function scoreNavigationSearch(value, rawQuery) {
  const query = normalizeNavigationText(rawQuery);
  if (!query) return 1;
  const haystack = normalizeNavigationText(value);
  if (haystack === query) return 1;
  if (haystack.includes(query)) return 0.9;
  const terms = query.split(' ').filter(term => term.length > 1 && !SEARCH_STOPWORDS.has(term));
  return terms.length > 0 && terms.every(term => haystack.includes(term)) ? 0.7 : 0;
}

export function matchesIntent(item, rawQuery) {
  return scoreNavigationSearch(directorySearchText(item), rawQuery) > 0;
}

/** Prefer actual titles/slugs, then phrase matches, then all-term matches. */
export function rankDirectoryTools(items, rawQuery) {
  const query = normalizeNavigationText(rawQuery);
  if (!query) return items.slice();
  return items.map((item, index) => {
    const score = scoreNavigationSearch(directorySearchText(item), query);
    const title = normalizeNavigationText(item.title);
    const slug = normalizeNavigationText(item.slug);
    const exactName = productNames(item.slug).some(name => normalizeNavigationText(name) === query);
    const bonus = exactName ? 4 : title === query || slug === query ? 3 : title.includes(query) ? 2 : 0;
    return { item, index, score: score ? score + bonus : 0 };
  }).filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index).map(entry => entry.item);
}

/** Preserve every alias for a shared destination, even when navigation deduplicates paths. */
export function directoryKeywordsByPath(items) {
  const byPath = new Map();
  for (const item of items) {
    const path = toolHref(item);
    const keywords = directorySearchText(item);
    byPath.set(path, [byPath.get(path), keywords].filter(Boolean).join(' '));
  }
  return byPath;
}

export const DIRECTORY = [...DIRECT_TOOLS, ...PRODUCT_TOOLS.map(item => ({ ...item, category: toolCategory(item) }))];
export const CATEGORIES = ['All', 'Research', 'Workspace', 'Learning', 'Funding', 'Collaboration', 'Specialized tools'];

// Resolve only registered slugs. Embedded tools keep their project chooser.
export function resolveDirectoryTool(slug) {
  const item = DIRECTORY.find(entry => entry.slug === slug);
  if (!item) return null;
  const href = toolHref(item);
  return { item, redirect: href === '/tools/' + slug ? null : href };
}

// Keep the highest ranked search result first, even across categories.
export function directoryGroupOrder(matches, query) {
  return query.trim() ? [...new Set(matches.map(item => item.category))] : CATEGORIES.slice(1);
}
