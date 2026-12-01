/** Pure multilingual retrieval planner; never treats workspace text as evidence. */
const RESEARCH_QUERY_TERMS = /(?:\bpapers?\b|\barticles?\b|\bliterature\b|\bevidence\b|\bstud(?:y|ies)\b|\bresearch(?:\s+gap)?\b|\bmethods?\b|\bmethodology\b|\bcitations?\b|\bpublications?\b|\bdoi\b|systematic review|clinical\s+(?:trials?|studies|evidence)|randomi[sz]ed\s+(?:controlled\s+)?trials?|controlled\s+trials?|\bexperiments?\b|δημοσιευ|βιβλιογραφ|ερευν|μελετ|μεθοδολογ|επιστημονικ|κλινικ|δοκιμ|πειραμα|\barthr|\bdimosiev|\berevn|\bmelet|\bmethodolog|\bvivliograph|\bapodeix|\bklin\w*|\bdokim\w*|\bpeiram\w*)/u;
const PEOPLE_QUERY_TERMS = /(?:\bcollaborat|\bresearchers?\b|\bauthors?\b|\binstitutions?\b|\buniversit(?:y|ies)\b|\bteams?\b|\bconsortium\b|συνεργα|ερευνητ|πανεπιστημ|ομαδα|\bsynerg|\berevnites?\b|\bsyggrafe|\bpanepist)/u;
const FUNDING_QUERY_TERMS = /(?:\bgrants?\b|\bfunding\b|\bcall for\b|\bopportunit|χρηματοδο|επιχορηγ|προσκλησ|\bxri?matodot|\bepixorig|\bprosklisi)/u;
const GREETINGS_ONLY = /^(?:hi|hello|hey|hey there|hello there|good morning|good afternoon|good evening|γεια|γεια σου|γεια σας|καλημερα|καλησπερα)[!?.\s]*$/u;
const GREEKLISH_TO_ENGLISH = new Map([
  ['arthro', 'article'], ['arthra', 'articles'], ['vivliografia', 'literature'],
  ['vivliografies', 'literature'], ['dimosiefsi', 'publication'], ['dimosiefseis', 'publications'],
  ['erevna', 'research'], ['erevnes', 'research'], ['erevnites', 'researchers'],
  ['erevniti', 'researcher'], ['meleti', 'study'], ['meletes', 'studies'],
  ['methodologia', 'methodology'], ['methodoi', 'methods'], ['apodeiksi', 'evidence'],
  ['apodeixeis', 'evidence'], ['stoixeia', 'evidence'], ['kena', 'gaps'],
  ['synergates', 'collaborators'], ['synergasia', 'collaboration'],
  ['panepistimio', 'university'], ['panepistimia', 'universities'], ['omada', 'team'],
  ['kliniki', 'clinical'], ['klinikes', 'clinical trials'], ['klinikon', 'clinical'],
  ['dokimi', 'trial'], ['dokimes', 'trials'], ['peirama', 'experiment'], ['peiramata', 'experiments'],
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
  ['κλινικη', 'clinical'], ['κλινικες', 'clinical trials'], ['κλινικων', 'clinical'],
  ['δοκιμη', 'trial'], ['δοκιμες', 'trials'], ['πειραμα', 'experiment'], ['πειραματα', 'experiments'],
  ['χρηματοδοτηση', 'funding'], ['επιχορηγηση', 'grant'], ['προσκληση', 'funding call'],
]);
function normalizedText(value) {
  return String(value || '').toLocaleLowerCase('en').normalize('NFD').replace(/\p{M}/gu, '');
}

/** Rule-based, multi-intent classification for scholarly evidence retrieval. */
export function classifyEyraResearchIntent(content, mode) {
  const text = normalizedText(content);
  const greetingOnly = GREETINGS_ONLY.test(text.trim());
  const tokens = text.match(/[\p{L}\p{M}]+/gu) || [];
  const expanded = tokens.map(token => GREEKLISH_TO_ENGLISH.get(token) || GREEK_TO_ENGLISH.get(token) || token).join(' ');
  const funding = !greetingOnly && (mode === 'funding' || FUNDING_QUERY_TERMS.test(text) || FUNDING_QUERY_TERMS.test(expanded));
  const people = !greetingOnly && (mode === 'team' || PEOPLE_QUERY_TERMS.test(text) || PEOPLE_QUERY_TERMS.test(expanded));
  const papers = !greetingOnly && (['research', 'impact'].includes(mode)
    || RESEARCH_QUERY_TERMS.test(text) || RESEARCH_QUERY_TERMS.test(expanded));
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
