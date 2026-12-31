import { requestedEyraWrites } from './eyra-write-intent.mjs';

// "Which projects do I have?" is about the person's own records, not the literature.
// Both a personal cue and a workspace noun are needed, so "projects on ageing" stays a search.
const plain = value => String(value || '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replaceAll('ς', 'σ');
const edge = pattern => new RegExp(`(?:^|[^\\p{L}])(?:${pattern})(?=$|[^\\p{L}])`, 'u');

const NOUN = edge([
  'projects?|notes?|tasks?|to-?dos?|goals?|habits?|calendar|events?|meetings?|notifications?|teams?|courses?|quiz(?:zes)?|flashcards?|decks?|library|saved (?:papers?|articles?|opportunities|researchers)|deadlines?|timesheet|workspace',
  'εργα|εργο|προτζεκτ|σημειωσεισ?|καθηκοντα|εργασιεσ|στοχο[ιυ]σ?|συνηθειεσ|ημερολογιο|ραντεβου|συναντησεισ?|ειδοποιησεισ|ομαδ(?:α|εσ)|μαθηματα|κουιζ|καρτεσ|βιβλιοθηκη|προθεσμι(?:α|εσ)|αποθηκευμενα (?:αρθρα|paper|papers)',
  'erga|ergo|protzekt|simeioseis|simiosis|kathikonta|ergasies|stox(?:oi|ous)|imerologio|hmerologio|sinantiseis|synantiseis|omad(?:a|es)|mathimata|vivliothiki|bibliothiki|prothesmi(?:a|es)',
].join('|'));
const PERSONAL = edge([
  'my|do i have|have i|am i|i have|i saved|did i',
  'μου|εχω|ειμαι|αποθηκευσα|εχουμε|μασ',
  'mou|moy|exo|exw|eimai|apothikeusa|exoume|mas',
].join('|'));
// Asking for evidence, advice or an explanation still needs the usual path.
const RESEARCH = edge('explain|how (?:to|do|can|should|could)|why|suggest|recommend|should i|help me|improve|compare|write|draft|εξηγησε|πωσ|γιατι|προτεινε|συγκρινε|γραψε|βοηθησε|pos na|giati|proteine|grapse|evidence|literature|studies|research on|papers? (?:about|on)|βιβλιογραφια|μελετεσ|ερευνεσ|αρθρα για|vivliografia|bibliografia|meletes|arthra gia');

export function isWorkspaceQuestion(request) {
  if (typeof request !== 'string' || request.length > 1000) return false;
  const writes = requestedEyraWrites(request);
  if (writes.project || writes.paper) return false;
  const text = plain(request);
  return NOUN.test(text) && PERSONAL.test(text) && !RESEARCH.test(text);
}
