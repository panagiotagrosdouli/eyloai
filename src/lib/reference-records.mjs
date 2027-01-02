// Turn a reference manager's export into Library records. Zotero, Mendeley,
// EndNote and Paperpile all write at least one of RIS, BibTeX or CSL JSON.
import { normalizeDoi } from './citation-verification.mjs';

export const REFERENCE_FILE_BYTES = 5 * 1024 * 1024;
export const REFERENCE_FILE_RECORDS = 1000;
const text = (value, limit = 500) => String(value ?? '').replace(/<[^>]{1,40}>/g, '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
const person = value => {
  const name = text(value, 200);
  const [family, ...given] = name.split(/\s*,\s*/);
  if (given.length) return { family, given: given.join(' ') };
  const words = name.split(' ');
  if (words.length < 2) return { family: name, given: '' };
  let start = words.length - 1;
  while (start > 1 && /^\p{Ll}/u.test(words[start - 1])) start -= 1;
  return { family: words.slice(start).join(' '), given: words.slice(0, start).join(' ') };
};
const year = value => String(value ?? '').match(/\b(1[5-9]\d\d|20\d\d)\b/)?.[1] || '';
const TYPES = { JOUR: 'journal-article', BOOK: 'book', CHAP: 'book-chapter', CONF: 'proceedings-article', CPAPER: 'proceedings-article', THES: 'dissertation', RPRT: 'report',
  article: 'journal-article', book: 'book', incollection: 'book-chapter', inbook: 'book-chapter', inproceedings: 'proceedings-article', conference: 'proceedings-article', phdthesis: 'dissertation', mastersthesis: 'dissertation', techreport: 'report',
  'article-journal': 'journal-article', chapter: 'book-chapter', 'paper-conference': 'proceedings-article', thesis: 'dissertation', report: 'report' };

function record(fields) {
  const authors = fields.authors.filter(item => item.family).slice(0, 200);
  const doi = normalizeDoi(text(fields.doi, 300));
  const title = text(fields.title, 1000);
  if (!title) return null;
  const metadata = { source: 'Imported file', doi, authors, title, container: text(fields.container, 300), year: year(fields.year) ? Number(year(fields.year)) : null, volume: text(fields.volume, 40), issue: text(fields.issue, 40), pages: text(fields.pages, 60).replace(/--+/g, '-'), publisher: text(fields.publisher, 200), type: TYPES[fields.type] || '' };
  return { title, authors: authors.map(item => `${item.given} ${item.family}`.trim()).join('; '), year: metadata.year, doi, summary: text(fields.abstract, 12_000), journal: metadata.container, source: metadata.container || 'Imported reference', url: doi ? `https://doi.org/${doi}` : '', tags: fields.tags.map(item => text(item, 60)).filter(Boolean).slice(0, 20), citation_metadata: metadata };
}

function fromRis(input) {
  const records = [];
  let current = null, last = '';
  for (const line of input.split(/\r?\n|\r/)) {
    const match = /^([A-Z][A-Z0-9]) {2}-\s?(.*)$/.exec(line);
    if (!match) { if (current && last && line.trim()) current[last][current[last].length - 1] += ` ${line.trim()}`; continue; }
    const [, tag, value] = match;
    if (tag === 'TY') { current = { TY: [value.trim()] }; last = ''; continue; }
    if (!current) continue;
    if (tag === 'ER') { records.push(current); current = null; continue; }
    (current[tag] ||= []).push(value); last = tag;
  }
  if (current) records.push(current);
  const first = (item, ...tags) => tags.map(tag => item[tag]?.[0]).find(Boolean) || '';
  return records.map(item => record({
    type: first(item, 'TY'), title: first(item, 'TI', 'T1', 'CT', 'BT'), authors: [...(item.AU || []), ...(item.A1 || [])].map(person), container: first(item, 'JO', 'JF', 'T2', 'JA'),
    year: first(item, 'PY', 'Y1', 'DA'), volume: first(item, 'VL'), issue: first(item, 'IS'), pages: [first(item, 'SP'), first(item, 'EP')].filter(Boolean).join('-'), publisher: first(item, 'PB'), doi: first(item, 'DO', 'M3'), abstract: first(item, 'AB', 'N2'), tags: item.KW || [],
  }));
}

const ACCENTS = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', '.': '\u0307', c: '\u0327', v: '\u030c', u: '\u0306', H: '\u030b', k: '\u0328', r: '\u030a' };
const SYMBOLS = { ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', textendash: '–', textemdash: '—' };
const fromTex = value => String(value)
  .replace(/\\(['`^"~=.])\s*\{?\\?([A-Za-z])\}?/g, (_, accent, letter) => (letter + ACCENTS[accent]).normalize('NFC'))
  .replace(/\\([cvuHkr])\s*\{\\?([A-Za-z])\}/g, (_, accent, letter) => (letter + ACCENTS[accent]).normalize('NFC'))
  .replace(/\\(ss|ae|AE|oe|OE|aa|AA|o|O|l|L|i|textendash|textemdash)(?:\{\}|\b)\s?/g, (_, name) => SYMBOLS[name])
  .replace(/\\([&%$#_{}])/g, '$1').replace(/\\(?:emph|textit|textbf|textrm|url|href)\b/g, '').replace(/[{}]/g, '').replace(/~/g, ' ');

function fromBibtex(input) {
  const records = [];
  for (let at = input.indexOf('@'); at >= 0; at = input.indexOf('@', at + 1)) {
    const head = /^@([A-Za-z]+)\s*([{(])/.exec(input.slice(at, at + 60));
    if (!head) continue;
    const type = head[1].toLowerCase();
    let position = at + head[0].length, depth = 1;
    const start = position;
    for (; position < input.length && depth; position += 1) {
      if (input[position] === '\\') position += 1;
      else if (input[position] === '{' || (head[2] === '(' && input[position] === '(')) depth += 1;
      else if (input[position] === '}' || (head[2] === '(' && input[position] === ')')) depth -= 1;
    }
    const body = input.slice(start, position - 1);
    at = position - 1;
    if (['comment', 'preamble', 'string'].includes(type)) continue;
    const fields = {};
    let cursor = body.indexOf(',') + 1;
    while (cursor > 0 && cursor < body.length) {
      const name = /^[\s,]*([A-Za-z][\w-]*)\s*=\s*/.exec(body.slice(cursor));
      if (!name) break;
      cursor += name[0].length;
      let value = '';
      if (body[cursor] === '{' || body[cursor] === '"') {
        const quote = body[cursor] === '"';
        let nested = quote ? 0 : 1;
        for (cursor += 1; cursor < body.length; cursor += 1) {
          const character = body[cursor];
          if (character === '\\') { value += character + (body[cursor + 1] ?? ''); cursor += 1; continue; }
          if (character === '{') nested += 1;
          if (character === '}') nested -= 1;
          if (quote ? character === '"' && nested === 0 : nested === 0) { cursor += 1; break; }
          value += character;
        }
      } else { value = /^[^,\s]*/.exec(body.slice(cursor))[0]; cursor += value.length; }
      fields[name[1].toLowerCase()] = value;
    }
    const get = name => fromTex(fields[name] || '');
    records.push(record({
      type, title: get('title'), authors: (fields.author || '').split(/\s+and\s+/i).filter(Boolean).map(name => /^\{.*\}$/.test(name.trim()) ? { family: text(fromTex(name), 200), given: '' } : person(fromTex(name))),
      container: get('journal') || get('journaltitle') || get('booktitle'), year: get('year') || get('date'), volume: get('volume'), issue: get('number') || get('issue'), pages: get('pages'), publisher: get('publisher') || get('school') || get('institution'), doi: get('doi'), abstract: get('abstract'), tags: get('keywords').split(/[,;]/),
    }));
  }
  return records;
}

function fromCsl(input) {
  const value = JSON.parse(input);
  const items = Array.isArray(value) ? value : Array.isArray(value?.items) ? value.items : null;
  if (!items) throw new Error('This JSON file has no reference list.');
  return items.map(item => item && typeof item === 'object' ? record({
    type: item.type, title: item.title, authors: (Array.isArray(item.author) ? item.author : []).map(name => ({ family: text([name?.['non-dropping-particle'], name?.family || name?.literal].filter(Boolean).join(' '), 200), given: text(name?.given, 200) })),
    container: item['container-title'], year: item.issued?.['date-parts']?.[0]?.[0] || item.issued?.raw || item.issued?.literal, volume: item.volume, issue: item.issue, pages: item.page, publisher: item.publisher, doi: item.DOI, abstract: item.abstract, tags: String(item.keyword || '').split(/[,;]/),
  }) : null);
}

/** @returns {{records: any[], skipped: number, duplicates: number, format: string}} */
export function readReferenceFile(name, input) {
  const value = String(input ?? '').replace(/^\uFEFF/, '').trim();
  if (!value) throw new Error('This file is empty.');
  if (value.length > REFERENCE_FILE_BYTES) throw new Error('Choose a reference file of 5 MB or less.');
  const format = /\.(?:json|csljson)$/i.test(name) || /^[[{]/.test(value) ? 'CSL JSON' : /^\s*@|\n\s*@\w+\s*[{(]/.test(value) ? 'BibTeX' : /^TY {2}-/m.test(value) ? 'RIS' : '';
  if (!format) throw new Error('Choose a RIS, BibTeX or CSL JSON file.');
  let parsed;
  try { parsed = format === 'RIS' ? fromRis(value) : format === 'BibTeX' ? fromBibtex(value) : fromCsl(value); }
  catch (error) { throw error instanceof SyntaxError ? new Error('This JSON file could not be read.') : error; }
  if (parsed.length > REFERENCE_FILE_RECORDS) throw new Error(`Import up to ${REFERENCE_FILE_RECORDS.toLocaleString('en')} references at a time.`);
  const seen = new Set(), records = [];
  let duplicates = 0;
  for (const item of parsed.filter(Boolean)) {
    const identity = importIdentity(item);
    if (seen.has(identity)) { duplicates += 1; continue; }
    seen.add(identity); records.push({ ...item, id: identity });
  }
  if (!records.length) throw new Error('No reference with a title was found in this file.');
  return { records, skipped: parsed.filter(item => !item).length, duplicates, format };
}

/** Stable across repeated imports, so importing twice does not save twice. */
export function importIdentity(item) {
  if (item.doi) return `doi:${item.doi}`;
  const words = `${item.title} ${item.year || ''} ${item.citation_metadata?.authors?.[0]?.family || ''}`.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `import:${words.slice(0, 180)}`;
}

/**
 * Save chosen references. Records already in the Library are left untouched, so
 * an interrupted import can simply be run again.
 */
export async function saveReferences({ entities, records, ownerId, signal, onProgress }) {
  const known = new Set();
  let offset = 0;
  for (let more = true; more;) {
    const page = await entities.SavedPaper.listPage('-created_date', 200, offset, ownerId);
    for (const item of page.items) {
      const doi = normalizeDoi(String(item.doi || ''));
      if (doi) known.add(`doi:${doi}`);
      if (item.source_id) known.add(String(item.source_id));
      known.add(importIdentity({ title: text(item.title, 1000), year: item.year, citation_metadata: item.citation_metadata || { authors: [person(String(item.authors || '').split(/;|\sand\s/)[0].split(/,\s(?=\S+\s)/)[0])] } }));
    }
    offset += page.items.length; more = page.hasMore && page.items.length > 0;
  }
  const waiting = records.filter(item => !known.has(item.id));
  const result = { saved: 0, existing: records.length - waiting.length, failed: [] };
  let next = 0;
  const worker = async () => {
    while (next < waiting.length && !signal?.aborted) {
      const { id, ...item } = waiting[next]; next += 1;
      try { await entities.SavedPaper.create({ ...item, source_id: id, source_index: 'Imported reference' }, ownerId); result.saved += 1; }
      catch (error) { if (error?.code === '23505') result.existing += 1; else result.failed.push(id); }
      onProgress?.(result.saved + result.existing + result.failed.length, records.length);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return { ...result, stopped: Boolean(signal?.aborted) };
}
