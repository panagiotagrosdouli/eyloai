// Deterministic tool narrowing is a cost and exposure boundary, not an
// authorization grant. Ambiguous requests retain model choice across the read-only
// allowlisted registry; the executor and RLS remain authoritative.
function normalize(value) {
  return String(value || '').normalize('NFC').replace(/"[^"]*"|“[^”]*”|«[^»]*»|\x60[^\x60]*\x60/gu, ' ').toLocaleLowerCase('en').normalize('NFD').replace(/([\p{Script=Greek}\p{Script=Latin}])\p{M}+/gu, '$1').normalize('NFC');
}

const ROUTES = [
  { intent: 'projects', pattern: /\bprojects?\b|εργα|προτζεκτ|\bproject\b|\b(?:ergo|erga|protzekt|workspace)\b/, tools: ['project.list', 'project.get'] },
  { intent: 'notes', pattern: /\bnotes?\b|σημειωσ|\bnotebook\b|\bsimiose?is?\b/, tools: ['notes.list', 'notes.search'] },
  { intent: 'tasks', pattern: /\btasks?\b|\btodos?\b|καθηκοντ|εργασιες|\bergasies\b/, tools: ['tasks.list'] },
  { intent: 'goals', pattern: /\bgoals?\b|στοχ\w*|\bstox\w*\b/, tools: ['goals.list'] },
  { intent: 'habits', pattern: /\bhabits?\b|ρουτινε|συνηθει|\bsynithe\w*\b|\broutine\b/, tools: ['habits.list'] },
  { intent: 'time_tracking', pattern: /\btime tracking\b|\btimesheets?\b|\btimer\b|\btime entries\b|\btracked time\b|χρονομετρ|καταγραφη χρονου|\bchronometr|\bxron\w*\b|\bkatagrap\w*\b/, tools: ['time.list_entries'] },
  { intent: 'calendar', pattern: /\bcalendar\b|\bevents?\b|ημερολογ|συμβαντ|ραντεβου|\bimerologio\b|\brantevou\b/, tools: ['calendar.list_events'] },
  { intent: 'meetings', pattern: /\bmeetings?\b|\bminutes\b|συναντησ|\bsynant\w*\b/, tools: ['meetings.list'] },
  { intent: 'notifications', pattern: /\bnotifications?\b|\balerts?\b|ειδοποιησ|\beidopoi\w*\b/, tools: ['notifications.list'] },
  { intent: 'teams', pattern: /\bteams?\b|\bteam members?\b|ομαδε|ομαδα|μελη ομαδ|\bomades?\b/, tools: ['teams.list'] },
  { intent: 'memory', pattern: /\bmemories\b|\bmemory\b|\bremembered preferences\b|\bwhat do you remember\b|τι θυμασαι|μνημη|\bti thymas\w*\b|\bmnim\w*\b/, tools: ['memory.search'] },
  { intent: 'learning', pattern: /\bcourses?\b|\blessons?\b|\bquizzes\b|\bquiz\b|\bflashcards?\b|\blearning\b|\bstudy materials\b|μαθημα|μαθησια|κουιζ|καρτελ|\b(?:mathima|mathimata|mathisi)\b/, tools: ['learning.list_flashcard_decks', 'learning.list_lessons', 'learning.list_progress', 'learning.list_courses', 'learning.list_quizzes'] },
  { intent: 'papers', pattern: /\bpapers?\b|\barticles?\b|\bpublications?\b|\bliterature\b|\bdoi\b|\bsaved research\b|\blibrary\b|\bmelet|\barth|\bdimosiev|\bvivliograph|\bmethodolog|\bevidence\b|επιστημονικ|βιβλιογραφ|δημοσιευ|μεθοδολογ|ερευν(?:α|ες|ας|ων)(?!\p{L})|μελετ|αρθρ|κλινικ|δοκιμ|πειραμα|τυχαιοποι|ελεγχομεν|παρεμβα|\b(?:erevna|erevnes|erevnas|erevnon)\b|\bklin\w*\b|\bdokim\w*\b/u, tools: ['research.search_publications', 'research.lookup_doi', 'library.search_papers', 'library.list_papers'] },
  { intent: 'funding', pattern: /\bfunding\b|\bgrants?\b|\bsaved opportunities\b|χρηματοδο|επιχορηγ|προσκλησ|\bxri?matodot|\bepixorig|\bprosklisi/, tools: ['funding.list_saved_opportunities'] },
  { intent: 'researchers', pattern: /\bresearchers?\b|\bauthors?\b|\bcollaborators?\b|\bsaved researchers\b|ερευνητ|συνεργατ|πανεπιστημ|\berevnites?\b|\bsynerg|\bpanepist/, tools: ['research.list_saved_researchers'] },
];

/**
 * @param {string} prompt
 * @param {Array<{name: string}>} registry
 * @param {{requestedWrites?: {project?: boolean, paper?: boolean}, preview?: boolean}} [options]
 */
export function routeEyraTools(prompt, registry, { requestedWrites = {}, preview = false } = {}) {
  if (!Array.isArray(registry)) throw new Error('EYRA tool registry is invalid.');
  const text = normalize(prompt);
  if (!text.trim()) return { tools: [], intents: [], strategy: 'model_fallback' };
  const matched = ROUTES.filter(route => route.pattern.test(text));
  const selectedNames = new Set(matched.flatMap(route => route.tools));
  if (requestedWrites.project === true) selectedNames.add('project.create');
  if (requestedWrites.paper === true) selectedNames.add('library.save_paper');
  if (preview) {
    for (const name of [...selectedNames]) {
      if (!['project.create', 'library.save_paper'].includes(name)) selectedNames.delete(name);
    }
  }

  // If deterministic rules cannot narrow the request, let the structured
  // provider tool call classify it. Writes still require explicit current-turn
  // intent at the executor regardless of this fallback.
  const tools = matched.length || requestedWrites.project || requestedWrites.paper
    ? registry.filter(tool => selectedNames.has(tool.name))
    : preview ? [] : registry.filter(tool => ROUTES.some(route => route.tools.includes(tool.name)));
  return {
    tools,
    intents: matched.map(route => route.intent),
    strategy: matched.length ? 'rules_then_model' : 'model_fallback',
  };
}
