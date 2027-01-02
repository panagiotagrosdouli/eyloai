// Export available scholarly metadata without inventing missing fields.
import { normalizeDoi } from '../lib/citation-verification.mjs';

const plain = value => String(value ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim();

// Escape one character at a time: a blanket second-pass brace escape would
// corrupt macros introduced for literal backslashes, tildes and carets.
const bibTeXSpecial = Object.freeze({
  '\\': '\\textbackslash{}',
  '{': '\\{', '}': '\\}',
  '&': '\\&', '%': '\\%', '$': '\\$', '#': '\\#', '_': '\\_',
  '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
});
export const escapeBibTeXText = value =>
  Array.from(plain(value), character => bibTeXSpecial[character] ?? character).join('');

const escapeRis = value => plain(value).replace(/\s+-\s+/g, ' - ');
const authorName = person => {
  if (typeof person === 'string') return plain(person);
  if (!person || typeof person !== 'object') return '';
  for (const name of [person.name, person.display_name]) {
    if (typeof name === 'string' && plain(name)) return plain(name);
  }
  const given = typeof person.given === 'string' ? plain(person.given) : '';
  const family = typeof person.family === 'string' ? plain(person.family) : '';
  return [given, family].filter(Boolean).join(' ');
};
const authorList = value => Array.isArray(value)
  ? value.map(authorName).filter(Boolean)
  : typeof value === 'string' ? splitAuthorText(plain(value)) : [];
// OpenAlex and Europe PMC records are saved as "Jane Smith, John Doe". Left as
// one string, BibTeX reads that as a single person. "Smith, John" stays whole.
function splitAuthorText(value) {
  const listed = value.split(/\s+and\s+|\s*;\s*/i).map(plain).filter(Boolean);
  if (listed.length !== 1) return listed;
  const people = value.replace(/\.$/, '').split(/\s*,\s*/).filter(Boolean);
  return people.length > 1 && people.every(person => /\s/.test(person)) ? people : listed;
}
// Names confirmed by Crossref keep surname and given name apart.
const recordAuthors = paper => Array.isArray(paper.citation_metadata?.authors) && paper.citation_metadata.authors.length
  ? paper.citation_metadata.authors.map(person => [plain(person?.family), plain(person?.given)].filter(Boolean).join(', ')).filter(Boolean)
  : Array.isArray(paper.authorships) && paper.authorships.some(item => plain(item?.author_name))
    ? paper.authorships.map(item => plain(item?.author_name)).filter(Boolean)
    : authorList(paper.authors);
// Fields confirmed by Crossref fill gaps in the saved index record.
const withCitationMetadata = paper => {
  const known = paper.citation_metadata;
  if (!known || typeof known !== 'object') return paper;
  return { ...paper, journal: known.container || paper.journal, volume: known.volume || paper.volume, issue: known.issue || paper.issue,
    pages: known.pages || paper.pages, publisher: known.publisher || paper.publisher, type: known.type || paper.type, publication_type: known.type ? undefined : paper.publication_type,
    year: known.year || paper.year };
};
const firstNonempty = (...values) => values.find(value => value !== undefined && value !== null && String(value).trim()) || '';
const doiValue = paper => normalizeDoi(firstNonempty(paper.doi, paper.DOI));
const INDEX_NAMES = new Set(['arxiv', 'crossref', 'europe pmc', 'openalex', 'pubmed', 'semantic scholar', 'web of science']);
const publicationContainer = (...values) => values.find(value =>
  typeof value === 'string' && plain(value) && !INDEX_NAMES.has(plain(value).toLowerCase())) || '';
const journalValue = paper => publicationContainer(
  paper.journal, paper.venue, paper.container_title, paper.containerTitle,
  paper.publication_title, paper.journal_name, paper.publication, paper.source);
const pagesValue = paper => firstNonempty(paper.pages, paper.page_range, paper.page);
const pageRange = value => {
  const match = /^(.*?)\s*[-–—]\s*(.*?)$/.exec(plain(value));
  return match ? [match[1], match[2]] : [plain(value), ''];
};
const JOURNAL_TYPES = new Set(['article','journal','journal-article','article-journal','journalarticle','review-article','reviewarticle']);
const CHAPTER_TYPES = new Set(['book-chapter','chapter','chapter-book','bookchapter','reference-entry']);
const CONFERENCE_TYPES = new Set(['conference-paper','conferencepaper','proceedings-article','paper-conference','inproceedings']);
// Explicit non-journal or unknown types must not become articles merely
// because a provider supplied a container or venue name.
function normalizedType(value) {
  return typeof value === 'string' ? plain(value).toLowerCase().replace(/[\s_]+/g, '-') : '';
}
function kindForType(type) {
  if (JOURNAL_TYPES.has(type)) return 'article';
  if (type === 'book' || type === 'monograph') return 'book';
  if (CHAPTER_TYPES.has(type)) return 'incollection';
  if (CONFERENCE_TYPES.has(type)) return 'inproceedings';
  if (type === 'dissertation' || type === 'thesis') return 'thesis';
  if (type === 'report') return 'report';
  return 'misc';
}
function exportRecordKind(paper) {
  if ((paper.type != null && typeof paper.type !== 'string')
    || (paper.publication_type != null && typeof paper.publication_type !== 'string')) return 'misc';
  const primary = normalizedType(paper.type);
  const secondary = normalizedType(paper.publication_type);
  // A contradictory type cannot establish a specific publication class.
  if (primary && secondary && kindForType(primary) !== kindForType(secondary)) return 'misc';
  const type = primary || secondary;
  if (type) return kindForType(type);
  // Retain the prior journal fallback only for untyped records without a
  // book-title field. No inference of peer review or publication status.
  if (!plain(paper.booktitle) && journalValue(paper)) return 'article';
  return 'misc';
}
const RIS_TYPES = new Map([['article','JOUR'],['book','BOOK'],['incollection','CHAP'],['inproceedings','CPAPER'],['thesis','THES'],['report','RPRT']]);
const containerValue = paper => publicationContainer(paper.booktitle, paper.container_title, paper.containerTitle, paper.publication_title, paper.venue, paper.journal);
const containerFor = (paper, kind) => kind === 'article' ? journalValue(paper)
  : (kind === 'incollection' || kind === 'inproceedings') ? containerValue(paper) : '';

const privateHostname = hostname => {
  const name = hostname.toLowerCase().replace(/\.$/, '');
  if (['localhost', '0.0.0.0', '::1'].includes(name)) return true;
  if (name.endsWith('.localhost') || name.endsWith('.local') || name.endsWith('.internal') || name.endsWith('.lan')) return true;
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(name);
  if (match) {
    const octets = match.slice(1).map(Number);
    if (octets.some(value => value > 255)) return true;
    const [a, b] = octets;
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19));
  }
  if (name === '[::]' || name === '[::1]' || /^\[(?:f[cd]|fe[89ab])/i.test(name)) return true;
  // URL canonicalization turns IPv4-mapped IPv6 into two final hex groups.
  const mapped = /^\[::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})\]$/i.exec(name);
  if (mapped) {
    const high = parseInt(mapped[1], 16), low = parseInt(mapped[2], 16);
    return privateHostname(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
  }
  return false;
};

// Do not export signed URLs, tokens, internal app routes, or tenant-local
// storage assets as if they were public bibliographic provenance.
export function publicBibliographyUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password
      || !url.hostname || privateHostname(url.hostname)) return '';
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    if (hostname === 'eyloai.vercel.app'
      || hostname === 'kbzjngpzxpniaumlupaa.supabase.co'
      || (hostname.endsWith('.supabase.co') && /^\/storage(?:\/|$)/i.test(url.pathname))) return '';
    if (/^\/(?:api|workspace|login|projects|library)(?:\/|$)/i.test(url.pathname)) return '';
    let sensitiveQuery = false;
    url.searchParams.forEach((_, key) => {
      if (/^(token|access_token|refresh_token|jwt|signature|sig|api_key|key|x-amz-signature|x-amz-credential|x-amz-security-token|x-goog-signature|x-goog-credential|authorization|client_secret|password|se)$/i.test(key)) sensitiveQuery = true;
    });
    if (sensitiveQuery) return '';
    if (url.hash) url.hash = '';
    return url.toString();
  } catch {
    return '';
  }
}
const labelFor = (paper, index) => {
  const surname = authorList(paper.authors)[0]?.split(/\s+/).pop()?.replace(/[^a-z0-9]/gi, '') || 'source';
  return (surname + (yearValue(paper.year) || 'nd') + String(index + 1)).toLowerCase();
};
const yearValue = value => {
  const year = plain(value);
  return /^\d{4}$/.test(year) ? year : '';
};

const validRecords = papers => Array.isArray(papers)
  ? papers.filter(paper => paper && typeof paper === 'object' && !Array.isArray(paper)) : [];

/**
 * `keyFor` lets a manuscript export use the same keys as its citations.
 * @param {any} papers
 * @param {{keyFor?: (paper: any) => string}} [options]
 */
export function toBibTeX(papers, { keyFor } = {}) {
  return validRecords(papers).map(withCitationMetadata).map((paper, index) => {
    const kind = exportRecordKind(paper);
    const fields = [['title', paper.title], ['author', recordAuthors(paper).join(' and ')],
      [kind === 'article' ? 'journal' : 'booktitle', containerFor(paper, kind)], ['volume', paper.volume], ['number', firstNonempty(paper.issue, paper.number)],
      ['pages', pagesValue(paper)], ['publisher', paper.publisher], ['year', yearValue(paper.year)],
      ['doi', doiValue(paper)], ['url', publicBibliographyUrl(paper.url)]];
    const bibKind = kind === 'thesis' || kind === 'report' ? 'misc' : kind;
    return '@' + bibKind + '{' + (keyFor?.(paper) || labelFor(paper, index)) + ',\n'
      + fields.filter(([, value]) => value).map(([key, value]) =>
        '  ' + key + ' = {' + escapeBibTeXText(value) + '}').join(',\n') + '\n}';
  }).join('\n\n');
}
export function toRIS(papers) {
  return validRecords(papers).map(withCitationMetadata).map(paper => {
    const kind = exportRecordKind(paper);
    const lines = ['TY  - ' + (RIS_TYPES.get(kind) || 'GEN')];
    const add = (tag, value) => { if (value) lines.push(tag + '  - ' + escapeRis(value)); };
    add('TI', paper.title);
    for (const author of recordAuthors(paper)) add('AU', author);
    add('T2', containerFor(paper, kind));
    add('VL', paper.volume);
    add('IS', firstNonempty(paper.issue, paper.number));
    const [startPage, endPage] = pageRange(pagesValue(paper));
    add('SP', startPage);
    add('EP', endPage);
    add('PB', paper.publisher);
    add('PY', yearValue(paper.year));
    add('DO', doiValue(paper));
    add('UR', publicBibliographyUrl(paper.url));
    lines.push('ER  - ');
    return lines.join('\r\n');
  }).join('\r\n\r\n');
}
