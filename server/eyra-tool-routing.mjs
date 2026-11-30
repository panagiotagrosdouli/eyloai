/** Route authenticated workspace tools from the latest user turn only. */
/** @type {Array<[string, RegExp]>} */
const INTENT_MATCHERS = [
  ['projects', /\b(?:project|projects|workspace|erg[o]?|ergasia|pr[o]?tzekt)\b|έργ(?:ο|ου|α|ων)|πρότζεκτ/u],
  ['notes', /\b(?:note|notes|notebook|notebooks|simiosi|simioseis)\b|σημειώσ(?:η|εις)|σημειωσ(?:η|εις)/u],
  ['tasks', /\b(?:task|tasks|todo|todos|habit|habits|reminder|reminders|to do|ergasies)\b|εργασί(?:α|ες)|συνήθει(?:α|ες)|υπενθύμισ(?:η|εις)/u],
  ['calendar', /\b(?:calendar|event|events|meeting|meetings|schedule|ραντεβού|imerologio|imerologi[o]?)\b|ημερολόγιο|συμβάν(?:τα)?/u],
  ['learning', /\b(?:course|courses|lesson|lessons|flashcard|flashcards|quiz|quizzes|learning progress|mathima|mathimata|mathisi)\b|μάθημα|μαθήματα|κάρτες επανάληψης|πρόοδος μάθησης/u],
  ['funding', /\b(?:funding|grant|grants|saved opportunities|funding opportunity|xrhmatodot|epixorig)\b|χρηματοδότησ(?:η|εις)|επιχορηγήσ(?:η|εις)|πρόσκληση χρηματοδότησης/u],
  ['researchers', /\b(?:researcher|researchers|author|authors|collaborator|collaborators|institution|institutions|university|universities|consortium)\b|ερευνητ(?:ής|ές|ρια|ριες)|συνεργάτ(?:ης|ες)|πανεπιστήμι(?:ο|α)|ιδρύματα/u],
  ['saved_papers', /\b(?:my library|saved papers?|papers? i saved|saved articles?|my saved publications|library)\b|βιβλιοθήκη μου|αποθηκευμέν(?:α|ες) (?:άρθρα|δημοσιεύσεις|εργασίες)|δημοσιεύσεις που αποθήκευσα/u],
  ['research', /\b(?:research|paper|papers|publication|publications|article|articles|literature|doi|citation|citations|study|studies|research gap|methodology|erevna|meleti|arthro|dim osieusi)\b|έρευν(?:α|ες)|δημοσίευσ(?:η|εις)|άρθρ(?:ο|α)|βιβλιογραφία|μελέτ(?:η|ες)|doi/u],
];

const TOOLS_BY_INTENT = {
  projects: ['project.list', 'project.get', 'project.create'],
  notes: ['notes.list', 'notes.search'],
  tasks: ['tasks.list'],
  calendar: ['calendar.list_events'],
  learning: ['learning.list_flashcard_decks', 'learning.list_lessons', 'learning.list_progress', 'learning.list_courses', 'learning.list_quizzes'],
  funding: ['funding.list_saved_opportunities'],
  researchers: ['research.list_saved_researchers'],
  saved_papers: ['library.search_papers', 'library.save_paper', 'library.list_papers'],
  research: ['research.search_publications', 'research.lookup_doi'],
};

function normalize(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/**
 * Conservative multilingual intent labels. This is a routing hint, never an
 * authorization decision; write tools retain their separate server checks.
 */
export function classifyEyraToolIntent(userRequest) {
  if (typeof userRequest !== 'string' || !userRequest.trim() || userRequest.length > 2000) {
    return { domains: [], confidence: 'none' };
  }
  const text = normalize(userRequest);
  let domains = INTENT_MATCHERS.filter(([, pattern]) => {
    const source = pattern.source.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return new RegExp(source, pattern.flags).test(text);
  }).map(([domain]) => domain);
  if (domains.includes('saved_papers') && !/\b(?:find|search|discover)\b|(?:vres|anazitise|anakalyps[e]?)/u.test(text)) {
    domains = domains.filter(domain => domain !== 'research');
  }
  return {
    domains,
    confidence: domains.length === 0 ? 'none' : domains.length === 1 ? 'high' : 'mixed',
  };
}

/** Return the tools relevant to this turn, preserving registry order. */
export function routeEyraTools(tools, userRequest, { allowProjectWrites = false, allowPaperWrites = false } = {}) {
  const intent = classifyEyraToolIntent(userRequest);
  if (!intent.domains.length) return [];
  const allowed = new Set(intent.domains.flatMap(domain => TOOLS_BY_INTENT[domain] || []));
  return tools.filter(tool => allowed.has(tool.name)
    && (tool.name !== 'project.create' || allowProjectWrites)
    && (tool.name !== 'library.save_paper' || allowPaperWrites));
}
