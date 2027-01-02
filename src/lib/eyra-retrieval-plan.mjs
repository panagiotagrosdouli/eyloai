import { greekTopicTerms } from './greek-research-terms.mjs';

/** Pure multilingual retrieval planner; never treats workspace text as evidence. */
const RESEARCH_QUERY_TERMS = /(?:\bpapers?\b|\barticles?\b|\bliterature\b|\bevidence\b|\bstud(?:y|ies)\b|\bresearch(?:\s+gap)?\b|\bmethods?\b|\bmethodology\b|\bcitations?\b|\bpublications?\b|\bdoi\b|systematic review|δημοσιευ|βιβλιογραφ|ερευν|μελετ|μεθοδολογ|επιστημονικ|\barthr|\bdimosiev|\berevn|\bmelet|\bmethodolog|\bvivliograph|\bapodeix)/u;
const CLINICAL_EXPERIMENTAL_TERMS = /(?:\bclinical\s+(?:trials?|studies|evidence|research)\b|\brandomi[sz]ed\s+(?:controlled\s+)?trials?\b|\bcontrolled\s+trials?\b|\bintervention\s+studies\b|\bexperimental\s+(?:studies|research|methodology)\b|\bcontrolled\s+experiments?\b|\blaboratory\s+experiments?\b|\blab\s+experiments?\b|\bclinical\s+research\b|κλινικ\p{L}*|τυχαιοποι\p{L}*|ελεγχομεν\p{L}*|παρεμβατικ\p{L}*|πειραματικ\p{L}*|πειραμα\p{L}*|δοκιμ\p{L}*|\bklin\w*|\bdokim\w*|\bpeiram\w*|\bparemvas\w*|\btyxaiopo\w*|\btixaiopo\w*)/u;
const SCHOLARLY_SEARCH_REQUEST = /(?:\b(?:find|search|look\s+up|look\s+for|retrieve|locate|identify|list|show(?:\s+me)?|summari[sz]e|compare|review)\b|\bwhat\s+(?:do|does)\b.{0,100}\b(?:show|say|report|find)\b|\bdo\b.{0,80}\b(?:trials?|studies|experiments?)\b.{0,50}\b(?:show|support|suggest|report)\b|\b(?:published|existing)\s+(?:clinical|experimental)\b|\b(?:evidence|literature)\s+(?:on|about|for)\b|\b(?:vres|psakse|anazetise|entopise|deikse)\b|βρες|αναζητησ\p{L}*|ψαξ\p{L}*|εντοπισ\p{L}*|δειξε|τι\s+δειχν\p{L}*|τι\s+αναφερ\p{L}*)/u;
const EXPERIMENT_DESIGN_REQUEST = /(?:\b(?:design|plan|propose|develop|create)\b.{0,70}\b(?:experiments?|stud(?:y|ies)|trials?|protocols?)\b|\b(?:experiments?|stud(?:y|ies)|trials?|protocols?)\b.{0,70}\b(?:design|plan|propose)\b|(?:σχεδιασ\p{L}*|προτειν\p{L}*|δημιουργ\p{L}*|οργανωσ\p{L}*).{0,70}(?:πειραμα\p{L}*|μελετ\p{L}*|δοκιμ\p{L}*|πρωτοκολλ\p{L}*)|(?:sxedias\w*|schedias\w*|protin\w*|dhmiourg\w*|organos\w*).{0,70}(?:peiram\w*|melet\w*|dokim\w*|protokoll\w*))/u;
const PERSONAL_MEDICAL_REQUEST = /(?:\b(?:diagnose\s+me|my\s+(?:symptoms|condition)|what\s+(?:dose|dosage|medicine)\s+(?:should|can)\s+i\s+(?:take|use)|should\s+i\s+(?:take|stop|change|increase|reduce)|is\s+it\s+safe\s+for\s+me\s+to\s+take|medical\s+advice)\b|(?:τι\s+δοσ\p{L}*\s+να\s+παρ\p{L}*|να\s+παρ\p{L}*\s+για\s+τα\s+συμπτωμ\p{L}*|εχω\s+συμπτωμ\p{L}*|να\s+σταματησ\p{L}*\s+το\s+φαρμακ\p{L}*)|(?:ti\s+dos\w*\s+na\s+par\w*|na\s+par\w*\s+gia\s+ta\s+symptom\w*|exw\s+symptom\w*|na\s+stamatis\w*\s+to\s+farmak\w*))/u;
const DEFINITION_OR_EDUCATION_REQUEST = /(?:^(?:define|what\s+is|teach\s+me\s+about)\b|\b(?:class|course|lesson|homework|quiz|exam|school\s+assignment)\b|^(?:τι\s+ειναι|ορισε|μαθε\s+με)(?!\p{L})|(?:^|[^\p{L}])(?:μαθημα\p{L}*|κουιζ|εξετασ\p{L}*|σχολικ\p{L}*\s+εργασ\p{L}*)(?!\p{L})|\b(?:mathima|koyiz|eksetas\w*|sxolik\w*\s+ergas\w*)\b)/u;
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
  ['dokimi', 'trial'], ['dokimes', 'trials'], ['dokimon', 'trials'],
  ['peirama', 'experiment'], ['peiramata', 'experiments'],
  ['peiramatiki', 'experimental'], ['peiramatikes', 'experimental studies'],
  ['paremvatiki', 'intervention'], ['paremvatikes', 'intervention studies'],
  ['tyxaiopoihmenes', 'randomized'], ['tixaiopoiimenes', 'randomized'],
  ['elegxomenes', 'controlled'],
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
  ['δοκιμη', 'trial'], ['δοκιμες', 'trials'], ['δοκιμων', 'trials'],
  ['πειραμα', 'experiment'], ['πειραματα', 'experiments'],
  ['πειραματικη', 'experimental'], ['πειραματικες', 'experimental studies'],
  ['παρεμβατικη', 'intervention'], ['παρεμβατικες', 'intervention studies'],
  ['τυχαιοποιημενες', 'randomized'], ['ελεγχομενες', 'controlled'],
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
  const searchAction = SCHOLARLY_SEARCH_REQUEST.test(text) || SCHOLARLY_SEARCH_REQUEST.test(expanded);
  const designRequest = EXPERIMENT_DESIGN_REQUEST.test(text) || EXPERIMENT_DESIGN_REQUEST.test(expanded);
  const personalMedicalRequest = PERSONAL_MEDICAL_REQUEST.test(text) || PERSONAL_MEDICAL_REQUEST.test(expanded);
  const educationRequest = DEFINITION_OR_EDUCATION_REQUEST.test(text) || DEFINITION_OR_EDUCATION_REQUEST.test(expanded);
  const clinicalExperimentalQuery = CLINICAL_EXPERIMENTAL_TERMS.test(text) || CLINICAL_EXPERIMENTAL_TERMS.test(expanded);
  const topicSpecificStudy = clinicalExperimentalQuery
    && tokens.length >= 5
    && /\b(?:on|about|for|in|among|of)\b|\b(?:gia|se|stin|sto|ston|twn)\b|(?:για|σε|στη|στην|στο|των)/u.test(text);
  const scholarlyTerms = RESEARCH_QUERY_TERMS.test(text) || RESEARCH_QUERY_TERMS.test(expanded);
  // A comparison inside an experimental design is not itself a literature request.
  const strongSearch = /(?:\b(?:find|search|retrieve|locate|look\s+for|look\s+up|published|existing|papers?|publications?|literature|evidence|citations?)\b|βρες|αναζητησ\p{L}*|ψαξ\p{L}*|βιβλιογραφ|δημοσιευ|\b(?:vres|psakse|anazetise|arthra|vivliografia)\b)/u;
  const explicitSearch = searchAction && (scholarlyTerms || clinicalExperimentalQuery)
    && (!designRequest || strongSearch.test(text) || strongSearch.test(expanded));
  const request_kind = greetingOnly ? 'greeting'
    : personalMedicalRequest && !explicitSearch ? 'medical_information'
      : designRequest && !explicitSearch ? 'experiment_design'
        : educationRequest && !explicitSearch ? 'education'
          : explicitSearch || topicSpecificStudy ? 'scientific_literature'
            : clinicalExperimentalQuery ? 'ambiguous_scientific' : 'general';
  const funding = !greetingOnly && (mode === 'funding' || FUNDING_QUERY_TERMS.test(text) || FUNDING_QUERY_TERMS.test(expanded));
  const people = !greetingOnly && (mode === 'team' || PEOPLE_QUERY_TERMS.test(text) || PEOPLE_QUERY_TERMS.test(expanded));
  const papers = !greetingOnly
    && !['medical_information', 'experiment_design', 'education', 'ambiguous_scientific'].includes(request_kind)
    && (['research', 'impact'].includes(mode) || explicitSearch || request_kind === 'scientific_literature');
  const intents = [papers && 'papers', people && 'people', funding && 'funding'].filter(Boolean);
  return { papers, people, funding, intents, multi_intent: intents.length > 1, request_kind };
}

/** Preserve the established three-flag contract for existing retrieval callers. */
export function shouldRetrieve(content, mode) {
  const { funding, people, papers } = classifyEyraResearchIntent(content, mode);
  return { funding, people, papers };
}

const KNOWN_GREEK = new Map([...GREEK_TO_ENGLISH].map(([word, english]) => [word.replace(/ς/gu, 'σ'), english]));

/** English search words for a question in Greek or Greeklish; null for any other text. */
export const englishTopic = content => /["“”]/.test(String(content)) ? null
  : greekTopicTerms(content, word => KNOWN_GREEK.get(word) || GREEKLISH_TO_ENGLISH.get(word));

export function compactQuery(content, workspaceContext) {
  const topic = englishTopic(content);
  if (topic) return topic.slice(0, 280);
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
