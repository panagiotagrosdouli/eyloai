/** Pure multilingual retrieval planner; never treats workspace text as evidence. */
const RESEARCH_QUERY_TERMS = /(?:\bpapers?\b|\barticles?\b|\bliterature\b|\bevidence\b|\bstud(?:y|ies)\b|\bresearch(?:\s+gap)?\b|\bmethods?\b|\bmethodology\b|\bcitations?\b|\bpublications?\b|\bdoi\b|systematic review|δημοσιευ|βιβλιογραφ|ερευν|μελετ|μεθοδολογ|επιστημονικ|\barthr|\bdimosiev|\berevn|\bmelet|\bmethodolog|\bvivliograph|\bapodeix)/u;
const PEOPLE_QUERY_TERMS = /(?:\bcollaborat|\bresearchers?\b|\bauthors?\b|\binstitutions?\b|\buniversit(?:y|ies)\b|\bteams?\b|\bconsortium\b|συνεργα|ερευνητ|πανεπιστημ|ομαδα|\bsynerg|\berevnites?\b|\bsyggrafe|\bpanepist)/u;
const FUNDING_QUERY_TERMS = /(?:\bgrants?\b|\bfunding\b|\bcall for\b|\bopportunit|χρηματοδο|επιχορηγ|προσκλησ|\bxri?matodot|\bepixorig|\bprosklisi)/u;
const GREETINGS_ONLY = /^(?:hi|hello|hey|hey there|hello there|good morning|good afternoon|good evening|γεια|γεια σου|γεια σας|καλημερα|καλησπερα)[!?.\s]*$/u;
const SPECIALIZED_SCIENTIFIC_QUERY = /(?:\bclinical\s+(?:trials?|stud(?:y|ies)|research|evidence)\b|\brandomi[sz]ed\s+(?:controlled\s+)?trials?\b|\bcontrolled\s+trials?\b|\brcts?\b|\b(?:laboratory|lab)\s+experiments?\b|\bcontrolled\s+experiments?\b|\bexperimental\s+(?:stud(?:y|ies)|research|methodolog\w*)\b|\bintervention\s+stud(?:y|ies)\b|κλινικ\w*|τυχαιοποι\w*.{0,30}(?:δοκιμ\w*|μελετ\w*)|(?:δοκιμ\w*|μελετ\w*).{0,30}τυχαιοποι\w*|ελεγχομεν\w*.{0,30}(?:δοκιμ\w*|μελετ\w*|πειραμα\w*)|(?:εργαστηριακ\w*|εργαστηρι\w*).{0,30}πειραμα\w*|πειραματικ\w*.{0,30}(?:μεθοδολογ\w*|μελετ\w*|ερευν\w*)|μελετ\w*.{0,30}παρεμβα\w*|\bklin\w*.{0,30}(?:trial|dokim|melet)|\b(?:tyxaiopoiim\w*|tychaiopoiim\w*).{0,30}(?:trial|dokim|melet)|\b(?:elegxomen\w*|elegchomen\w*).{0,30}(?:trial|dokim|melet|peiram)|\b(?:ergastiriak\w*|ergastiri\w*).{0,30}peiram|\bpeiramatik\w*.{0,30}(?:methodolog|melet|erevn)|\bparemvasi\w*.{0,30}melet)/u;
const EXPERIMENT_DESIGN_REQUEST = /(?:\b(?:design|plan|develop|write|draft|create|conduct|run)\b.{0,70}\b(?:clinical\s+)?(?:trials?|stud(?:y|ies)|experiments?|protocol|methodolog\w*)\b|\bhow\s+(?:do|can|should)\s+i\s+(?:design|plan|conduct|run)\b|(?:σχεδια[\p{L}]*|καταρτισ[\p{L}]*|οργανω[\p{L}]*|πρωτοκολλ[\p{L}]*).{0,70}(?:κλινικ[\p{L}]*|δοκιμ[\p{L}]*|μελετ[\p{L}]*|πειραμα[\p{L}]*|ερευν[\p{L}]*)|\b(?:sxedias\w*|schedias\w*|katartis\w*|organos\w*|protokoll\w*).{0,70}(?:klin\w*|dokim\w*|melet\w*|peiram\w*|erevn\w*))/u;
const EXPLICIT_SCIENTIFIC_SEARCH = /(?:\b(?:find|search|look\s+for|retrieve|list|show|review|literature|papers?|publications?|evidence)\b|\b(?:vres|psakse|anazitise|deikse|lista|vivliografia|arthra|dimosiefseis)\b|βρε\w*|ψαξ\w*|αναζητ\w*|δειξ\w*|βιβλιογραφ\w*|δημοσιευ\w*|τεκμηρι\w*)/u;
const GREEKLISH_TO_ENGLISH = new Map([
  ['arthro', 'article'], ['arthra', 'articles'], ['vivliografia', 'literature'],
  ['vivliografies', 'literature'], ['dimosiefsi', 'publication'], ['dimosiefseis', 'publications'],
  ['erevna', 'research'], ['erevnes', 'research'], ['erevnites', 'researchers'],
  ['erevniti', 'researcher'], ['meleti', 'study'], ['meletes', 'studies'],
  ['methodologia', 'methodology'], ['methodoi', 'methods'], ['apodeiksi', 'evidence'],
  ['apodeixeis', 'evidence'], ['stoixeia', 'evidence'], ['kena', 'gaps'],
  ['synergates', 'collaborators'], ['synergasia', 'collaboration'],
  ['panepistimio', 'university'], ['panepistimia', 'universities'], ['omada', 'team'],
  ['dokimi', 'trial'], ['dokimes', 'trials'], ['kliniki', 'clinical'], ['klinikes', 'clinical trials'],
  ['kliniko', 'clinical'], ['klinika', 'clinical'], ['peiramatiki', 'experimental'],
  ['peiramatiko', 'experimental'], ['peiramata', 'experiments'], ['ergastiriako', 'laboratory'],
  ['ergastiriaki', 'laboratory'], ['tyxaiopoiimeni', 'randomized'], ['tychaiopoiimeni', 'randomized'],
  ['elegxomeni', 'controlled'], ['elegchomeni', 'controlled'], ['paremvasi', 'intervention'],
  ['paremvaseon', 'intervention'],
  ['xrimatodotisi', 'funding'], ['xrhmatodothsh', 'funding'], ['epixorigisi', 'grant'],
  ['epichorigisi', 'grant'], ['prosklisi', 'funding call'],
]);
const GREEK_TO_ENGLISH = new Map([
  ['αρθρο', 'article'], ['αρθρα', 'articles'], ['βιβλιογραφια', 'literature'],
  ['δημοσιευση', 'publication'], ['δημοσιευσεις', 'publications'], ['ερευνα', 'research'],
  ['ερευνες', 'research'], ['ερευνητες', 'researchers'], ['μελετη', 'study'],
  ['μελετες', 'studies'], ['μεθοδολογια', 'methodology'], ['μεθοδοι', 'methods'],
  ['αποδειξη', 'evidence'], ['αποδειξεις', 'evidence'], ['στοιχεια', 'evidence'],
  ['κενα', 'gaps'], ['συνεργατες', 'collaborators'], ['συνεργασια', 'collaboration'],
  ['πανεπιστημιο', 'university'], ['πανεπιστημια', 'universities'], ['ομαδα', 'team'],
  ['δοκιμη', 'trial'], ['δοκιμες', 'trials'], ['κλινικη', 'clinical'], ['κλινικες', 'clinical trials'],
  ['κλινικο', 'clinical'], ['κλινικα', 'clinical'], ['πειραματικη', 'experimental'],
  ['πειραματικο', 'experimental'], ['πειραματα', 'experiments'], ['εργαστηριακο', 'laboratory'],
  ['εργαστηριακη', 'laboratory'], ['τυχαιοποιημενη', 'randomized'], ['ελεγχομενη', 'controlled'],
  ['παρεμβαση', 'intervention'], ['παρεμβασεων', 'intervention'],
  ['χρηματοδοτηση', 'funding'], ['επιχορηγηση', 'grant'], ['προσκληση', 'funding call'],
]);
function normalizedText(value) {
  return String(value || '').toLocaleLowerCase('en').normalize('NFD').replace(/\p{M}/gu, '');
}

/** Distinguish requests for published evidence from requests to plan an experiment. */
export function classifyScientificResearchAction(content) {
  const text = normalizedText(content);
  const tokens = text.match(/[\p{L}\p{M}]+/gu) || [];
  const expanded = tokens.map(token => GREEKLISH_TO_ENGLISH.get(token) || GREEK_TO_ENGLISH.get(token) || token).join(' ');
  const scientificQuery = SPECIALIZED_SCIENTIFIC_QUERY.test(text) || SPECIALIZED_SCIENTIFIC_QUERY.test(expanded);
  if (!scientificQuery) return null;
  const designRequest = EXPERIMENT_DESIGN_REQUEST.test(text) || EXPERIMENT_DESIGN_REQUEST.test(expanded);
  const explicitSearch = EXPLICIT_SCIENTIFIC_SEARCH.test(text) || EXPLICIT_SCIENTIFIC_SEARCH.test(expanded);
  if (designRequest && !explicitSearch) return 'experiment_design';
  return 'published_evidence_search';
}

/** Rule-based, multi-intent classification for scholarly evidence retrieval. */
export function classifyEyraResearchIntent(content, mode) {
  const text = normalizedText(content);
  const greetingOnly = GREETINGS_ONLY.test(text.trim());
  const tokens = text.match(/[\p{L}\p{M}]+/gu) || [];
  const expanded = tokens.map(token => GREEKLISH_TO_ENGLISH.get(token) || GREEK_TO_ENGLISH.get(token) || token).join(' ');
  const funding = !greetingOnly && (mode === 'funding' || FUNDING_QUERY_TERMS.test(text) || FUNDING_QUERY_TERMS.test(expanded));
  const people = !greetingOnly && (mode === 'team' || PEOPLE_QUERY_TERMS.test(text) || PEOPLE_QUERY_TERMS.test(expanded));
  const scientificAction = classifyScientificResearchAction(content);
  const designOnly = scientificAction === 'experiment_design';
  const papers = !greetingOnly && !designOnly && (['research', 'impact'].includes(mode)
    || RESEARCH_QUERY_TERMS.test(text) || RESEARCH_QUERY_TERMS.test(expanded)
    || scientificAction === 'published_evidence_search');
  const intents = [papers && 'papers', people && 'people', funding && 'funding'].filter(Boolean);
  return { papers, people, funding, intents, multi_intent: intents.length > 1 };
}

/** Preserve the established three-flag contract for existing retrieval callers. */
export function shouldRetrieve(content, mode) {
  const { funding, people, papers } = classifyEyraResearchIntent(content, mode);
  return { funding, people, papers };
}

export function compactQuery(content, workspaceContext) {
  const tokens = normalizedText(content).match(/[\p{L}\p{M}]+/gu) || [];
  const expansions = [...new Set(tokens.flatMap(token => {
    const expansion = GREEKLISH_TO_ENGLISH.get(token) || GREEK_TO_ENGLISH.get(token);
    return expansion ? expansion.split(' ') : [];
  }))];
  const genericEnglish = /\b(my|current|project|work|research|review|analyze)\b/gi;
  const genericGreek = /(μου|έργο|έρευνα|ανάλυσ[ηε]|αξιολόγησ[ηε])/gi;
  const genericGreeklish = /\b(?:apo|gia|kai|me|mou|parakalo|psaxno|psakse|to|tis|stin|sto)\b/gi;
  const cleaned = [String(content).replace(genericEnglish, ' ').replace(genericGreek, ' ')
    .replace(genericGreeklish, ' ').replace(/\s+/g, ' ').trim(), ...expansions].filter(Boolean).join(' ');
  const interestLine = workspaceContext
    .split('\n')
    .find(line => line.startsWith('Research Interests:')) || '';
  const interest = interestLine
    .replace('Research Interests:', '')
    .replace(/Not yet specified.*/i, '')
    .trim()
    .slice(0, 140);
  const projectLine = workspaceContext
    .split('\n')
    .find(line => /^- ".+" \[(active|planning)\]:/i.test(line)) || '';
  const project = projectLine.replace(/^- /, '').trim().slice(0, 180);
  const contextAnchor = [interest, project].filter(Boolean).join(' ');
  return (cleaned.length >= 18 ? cleaned : `${cleaned} ${contextAnchor}`).trim().slice(0, 280) || content.slice(0, 280);
}
