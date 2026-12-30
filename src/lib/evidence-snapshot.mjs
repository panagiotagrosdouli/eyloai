// Reads study design, sample and finding from an abstract by rule, never by guesswork:
// every value keeps the exact sentence it came from, and anything unclear stays empty.

/** @type {Array<[string, RegExp]>} */
const DESIGNS = [
  ['Meta-analysis', /\bmeta-?\s?analy(?:sis|ses|tic)\b/i],
  ['Systematic review', /\b(?:systematic(?:ally)? (?:literature )?review(?:ed)?|umbrella review|scoping review)\b/i],
  ['Randomized trial', /\brandomi[sz]ed\b[^.]{0,60}\b(?:trial|study|experiment)\b|\brandomly (?:assigned|allocated)\b|\b(?:were|was) randomi[sz]ed\b|\bRCT\b/i],
  ['Cohort study', /\bcohort\b|\blongitudinal (?:study|survey|analysis)\b/i],
  ['Case-control study', /\bcase-?\s?control\b/i],
  ['Cross-sectional study', /\bcross-?\s?sectional\b/i],
  ['Qualitative study', /\bqualitative (?:study|research|analysis|interviews?|design)\b|\bsemi-?structured interviews?\b|\bfocus groups?\b/i],
  ['Case report', /\bcase (?:report|series)\b/i],
  ['Animal or lab study', /\b(?:in vitro|in vivo|mice|rats|murine|zebrafish)\b/i],
  ['Simulation or model', /\b(?:simulations?|computational model|numerical model|agent-based model)\b/i],
  ['Survey', /\b(?:online|national|questionnaire|web-based) survey\b|\bquestionnaires?\b/i],
  ['Narrative review', /\b(?:narrative|literature|this) review\b|\bwe review\b/i],
];
export const DESIGN_LABELS = [...DESIGNS.map(([label]) => label), 'Not found'];

// A sentence that calls for a design, or rules it out, does not describe the paper's own design.
const NOT_OWN_DESIGN = /\b(?:future|needed|warranted|lack(?:ing)? of|no randomi[sz]ed|few|previous(?:ly)?|prior|recent|existing|non-?randomi[sz]ed|should)\b/i;
const PEOPLE = '(?:participants?|patients?|adults?|children|adolescents?|students?|women|men|individuals|subjects|people|persons|volunteers|respondents|infants|teachers|nurses|households|mice|rats|animals)';
// A bare 1900-2099 is a year, and small connecting words mean the number counts something else.
const COUNT = '(\\d{1,3}(?:[,\\s]\\d{3})+|(?!(?:19|20)\\d{2}\\b)\\d{1,7})';
const BETWEEN = '(?:(?!(?:for|of|in|to|with|from|by|on|at|the|were|was|had|per|weeks?|months?|years?|days?|hours?)\\s)[a-z-]+\\s+){0,4}?';
const PEOPLE_COUNT = new RegExp(`(?<![\\d.,%–-])${COUNT}\\s+${BETWEEN}${PEOPLE}\\b`, 'i');
const N_EQUALS = new RegExp(`\\bn\\s*=\\s*${COUNT}(?![\\d.]*%)`, 'i');
const STUDY_COUNT = new RegExp(`(?<![\\d.,%–-])${COUNT}\\s+${BETWEEN}(?:studies|trials|articles|RCTs|papers|publications|reviews)\\b`, 'i');
// "137 publications identified, 9 studies were included": the included studies are the sample.
const NOUNS = '(?:studies|trials|articles|RCTs|papers|publications|reviews)';
const INCLUDED_AFTER = new RegExp(`(?<![\\d.,%–-])${COUNT}\\s+${BETWEEN}${NOUNS}(?=\\s+(?:(?:were|was)\\s+)?(?:finally\\s+)?(?:included|retained|met|eligible))`, 'i');
const INCLUDED_BEFORE = new RegExp(`(?<=\\b(?:included|retained)\\s+(?:a total of\\s+)?)${COUNT}\\s+${BETWEEN}${NOUNS}\\b`, 'i');
const SAMPLED = /\b(?:includ|enrol|recruit|randomi|assign|allocat|participat|sampl|total of|complet|analy[sz]|survey|interview|compris|consist|n\s*=|met (?:the )?(?:inclusion|eligibility)|studied|examined|data from)/i;
const SCREENING = /\b(?:screen(?:ed|ing)|full-?text|records|narrowed|abstracts were)\b/i;
const NOT_YET_SAMPLED = /\b(?:underwent screening|(?:were|was) screened|assessed for eligibility|(?:were|was) (?:invited|approached))\b/i;
const BACKGROUND = /\b(?:million|billion|worldwide|globally|prevalence|estimated|every year|per year|annually)\b/i;
const CONCLUSION = /^(?:authors['’]? )?(?:conclusions? and relevance|conclusions?|interpretation|significance)\s*[:.–-]?\s+/i;
const FINDING = /\b(?:we (?:found|show|showed|demonstrate|demonstrated|conclude|observed)|(?:our|these|the|study) (?:results?|findings?|data|analys[ie]s) (?:show|showed|suggest|suggested|indicate|indicated|demonstrate|demonstrated|reveal|revealed|support|confirm)|was associated with|were associated with|significantly (?:improved|reduced|increased|decreased|higher|lower|better|greater)|in conclusion|no significant (?:difference|effect|association)|did not (?:improve|reduce|increase|differ))\b/i;

// Weaker wording counts only in the second half of an abstract, after the background.
const LATE_FINDING = /^(?:in summary|overall|taken together|in conclusion|to conclude|collectively)\b|\b(?:our|this|the|human|clinical|available|current) (?:\w+ )?(?:reviews?|stud(?:y|ies)|trials?|evidence|data|findings?|results?|analys[ie]s) (?:shows?|showed|suggests?|suggested|supports?|supported|indicates?|indicated|finds?|found|demonstrates?|demonstrated)\b/i;

const text = value => String(value ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

export function abstractSentences(value) {
  const guarded = text(value)
    .replace(/\b(e\.g|i\.e|vs|et al|approx|Dr|Fig|no|cf)\./gi, '$1\u0000')
    .replace(/(\d)\.(\d)/g, '$1\u0000$2');
  return guarded.split(/(?<=[.!?])\s+(?=[A-Z0-9("“])/).map(part => part.replaceAll('\u0000', '.').trim()).filter(Boolean);
}

function readDesign(title, sentences, type) {
  const named = DESIGNS.find(([, pattern]) => pattern.test(title));
  if (named) return { value: named[0], quote: title, from: 'title' };
  // An indexed review discusses other people's trials; only a synthesis label can refine it.
  const indexedReview = /\breview\b/i.test(type);
  if (/\breview\b/i.test(title)) return { value: 'Narrative review', quote: title, from: 'title' };
  for (const [label, pattern] of indexedReview ? DESIGNS.slice(0, 2) : DESIGNS) {
    const quote = sentences.find(sentence => pattern.test(sentence) && !NOT_OWN_DESIGN.test(sentence));
    if (quote) return { value: label, quote, from: 'abstract' };
  }
  return indexedReview ? { value: 'Narrative review', quote: 'Listed as a review by the source index.', from: 'index' } : null;
}

function readSample(sentences, design) {
  const review = design === 'Meta-analysis' || design === 'Systematic review';
  const patterns = review ? [INCLUDED_AFTER, INCLUDED_BEFORE, STUDY_COUNT, PEOPLE_COUNT] : [PEOPLE_COUNT, N_EQUALS];
  const usable = sentences.filter(sentence => SAMPLED.test(sentence) && !BACKGROUND.test(sentence) && !NOT_YET_SAMPLED.test(sentence));
  for (const pattern of patterns) {
    for (const quote of usable) {
      if (pattern === STUDY_COUNT && SCREENING.test(quote)) continue;
      // Several "n =" values are the arms of a study, not its size.
      if (pattern === N_EQUALS && (quote.match(/\bn\s*=/gi) || []).length > 1) continue;
      const match = quote.replace(/\s*\([^()]*\)/g, part => pattern === N_EQUALS ? part : '').match(pattern);
      if (match) return { value: match[0].replace(/\s+/g, ' ').trim(), quote, from: 'abstract' };
    }
  }
  return null;
}

function readFinding(sentences) {
  const labelled = sentences.find(sentence => CONCLUSION.test(sentence) && sentence.replace(CONCLUSION, '').length > 30);
  const quote = labelled ? labelled.replace(CONCLUSION, '') : sentences.findLast(sentence => FINDING.test(sentence))
    || sentences.slice(Math.floor(sentences.length / 2)).findLast(sentence => LATE_FINDING.test(sentence));
  return quote ? { value: quote, quote, from: 'abstract' } : null;
}

export function evidenceSnapshot(paper) {
  const sentences = abstractSentences(paper?.summary);
  const design = readDesign(text(paper?.title), sentences, text(paper?.type));
  return { hasAbstract: sentences.length > 0, design, sample: readSample(sentences, design?.value), finding: readFinding(sentences) };
}

const known = row => [row.design, row.sample, row.finding].filter(Boolean).length;

/** Studies with the most readable evidence come first; search order is kept within ties. */
export function evidenceRows(papers) {
  return (Array.isArray(papers) ? papers : []).filter(paper => paper?.title).map((paper, index) => ({
    key: String(paper._dedupeKey || paper.id || paper.url || `${paper.title}-${index}`), paper, ...evidenceSnapshot(paper),
  })).sort((a, b) => known(b) - known(a));
}

/** Designs present in the rows, strongest kind of synthesis first, with counts. */
export function designCounts(rows) {
  return DESIGN_LABELS.map(label => [label, rows.filter(row => (row.design?.value || 'Not found') === label).length]).filter(([, count]) => count > 0);
}

const csvCell = value => {
  let cell = text(value);
  if (/^[=+@\t\r-]/u.test(cell)) cell = `'${cell}`;
  return `"${cell.replaceAll('"', '""')}"`;
};

export function evidenceCsv(rows) {
  const header = ['Title', 'Authors', 'Year', 'Study design', 'Design source text', 'Sample', 'Sample source text', 'Finding (verbatim)', 'Citations', 'Retracted', 'DOI', 'URL'];
  const lines = rows.map(({ paper, design, sample, finding }) => [paper.title, paper.authors, paper.year, design?.value, design?.quote, sample?.value, sample?.quote, finding?.quote,
    paper.cited_by_count, paper.is_retracted === true || paper.publication_status === 'retracted' ? 'yes' : '', paper.doi, paper.url]);
  return [header, ...lines].map(line => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
