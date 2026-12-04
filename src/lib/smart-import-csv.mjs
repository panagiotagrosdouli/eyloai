import { strFromU8, unzipSync } from 'fflate';

// Strict, bounded delimited import. Empty logical records are observations, not separators.
export function parseSmartImportCsv(input, delimiter = 'auto', limits = { bytes: 1048576, rows: 100, columns: 12, fieldCharacters: 500 }) {
  if (typeof input !== 'string' || new TextEncoder().encode(input).length > limits.bytes) throw new Error('CSV exceeds the supported file size.');
  const source = input.replace(/^\uFEFF/, '');
  function parse(sep) {
    const rows = []; let row = [], cell = '', state = 'start', ended = false;
    const field = () => { if (cell.length > limits.fieldCharacters) throw new Error('A CSV cell exceeds the supported size.'); row.push(cell); cell = ''; state = 'start'; if (row.length > limits.columns) throw new Error('CSV exceeds the column limit.'); };
    const record = () => { field(); rows.push(row); row = []; if (rows.length > limits.rows + 1) throw new Error('CSV exceeds the row limit.'); };
    for (let i = 0; i < source.length; i++) {
      const c = source[i]; ended = false;
      if (state === 'quoted') {
        if (c === '"' && source[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') state = 'closed';
        else cell += c;
      } else if (c === sep) field();
      else if (c === '\r' || c === '\n') { if (c === '\r' && source[i+1] === '\n') i++; record(); ended = true; }
      else if (state === 'closed') throw new Error('Malformed quotation: unexpected character after closing quote.');
      else if (c === '"') { if (state !== 'start') throw new Error('Malformed quotation inside an unquoted field.'); state = 'quoted'; }
      else { cell += c; state = 'plain'; }
      if (cell.length > limits.fieldCharacters) throw new Error('A CSV cell exceeds the supported size.');
    }
    if (state === 'quoted') throw new Error('The CSV contains an unterminated quoted field.');
    if (!ended && source.length) record();
    if (rows.length < 2) throw new Error('Include a header and at least one observation.');
    const headers = rows.shift().map(value => value.trim());
    if (headers.some(h => !h || h.length > 100)) throw new Error('Headers must contain 1 to 100 characters.');
    if (new Set(headers.map(h => h.toLowerCase())).size !== headers.length) throw new Error('CSV column headers must be unique.');
    const data = rows.map((r,i) => { if (r.length !== headers.length) { if (r.length === 1 && r[0] === '') return headers.map(() => ''); throw new Error('CSV row ' + (i+2) + ' has a different number of columns.'); } return r; });
    return { headers, rows: data, delimiter: sep };
  }
  if ([',',';','\t'].includes(delimiter)) return parse(delimiter);
  if (delimiter !== 'auto') throw new Error('Unsupported delimiter.');
  const candidates = []; let firstError;
  for (const sep of [',',';','\t']) { try { candidates.push(parse(sep)); } catch (error) { firstError ||= error; } }
  const multi = candidates.filter(c => c.headers.length > 1);
  if (multi.length === 1) return multi[0];
  if (multi.length > 1) throw new Error('Ambiguous delimiter. Choose comma, semicolon or tab explicitly.');
  if (candidates.length && !/[,;\t]/.test(source)) return candidates[0];
  throw firstError || new Error('Choose the delimiter explicitly.');
}
export function mapSmartImportWorkbook(parsed, labels) {
  if (!Array.isArray(labels) || labels.length !== parsed.headers.length) throw new Error('Map every source column without dropping observations.');
  const headers = labels.map(label => label.trim());
  if (headers.some(label => !label || label.length > 100)) throw new Error('Column labels must contain 1 to 100 characters.');
  if (new Set(headers.map(label => label.toLocaleLowerCase())).size !== headers.length) throw new Error('Column labels must be unique.');
  return { version: 1, title: 'Imported workbook', headers, rows: parsed.rows.map(row => [...row]) };
}

const MAX_XLSX_BYTES = 1024 * 1024;
const MAX_XLSX_EXPANDED_BYTES = 4 * 1024 * 1024;
const MAX_XLSX_ENTRIES = 64;
const MAX_XLSX_CELLS = 101 * 12;

function safeXml(xml, label) {
  if (typeof xml !== 'string' || /<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(xml)) throw new Error(`${label} contains unsupported XML declarations.`);
  return xml;
}

function xmlAttributes(source) {
  const attributes = {};
  const pattern = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of source.matchAll(pattern)) attributes[match[1]] = decodeXml(match[2] ?? match[3] ?? '');
  return attributes;
}

function decodeXml(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_all, entity) => {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    if (entity[0] !== '#') return named[entity.toLowerCase()];
    const code = entity[1].toLowerCase() === 'x' ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
    if (!Number.isInteger(code) || code < 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) throw new Error('Workbook contains an invalid XML character reference.');
    return String.fromCodePoint(code);
  }).replace(/&(?!(?:#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);)/gi, () => { throw new Error('Workbook contains an invalid XML entity.'); });
}

function xmlText(xml, tag) {
  const escapedTag = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...xml.matchAll(new RegExp(`<${escapedTag}\\b[^>]*>([\\s\\S]*?)<\\/${escapedTag}>`, 'gi'))]
    .map(match => decodeXml(match[1].replace(/<[^>]*>/g, ''))).join('');
}

function columnIndex(reference) {
  const match = /^([A-Z]{1,3})([1-9]\d{0,2})$/i.exec(reference || '');
  if (!match) throw new Error('Workbook contains an invalid cell reference.');
  let column = 0;
  for (const char of match[1].toUpperCase()) column = column * 26 + char.charCodeAt(0) - 64;
  return { column: column - 1, row: Number(match[2]) - 1 };
}

/**
 * Read the first visible worksheet as plain cell values. This parser never runs
 * formulas, macros, links or workbook connections. Formula cells use only their
 * last saved cached value; a formula without one imports as blank.
 */
export function parseSmartImportXlsx(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || []);
  if (!bytes.length || bytes.length > MAX_XLSX_BYTES) throw new Error('XLSX must be between 1 byte and 1 MiB.');
  let entryCount = 0;
  let expandedBytes = 0;
  const files = unzipSync(bytes, { filter: file => {
    entryCount += 1;
    if (entryCount > MAX_XLSX_ENTRIES) throw new Error('XLSX exceeds the 64 file limit.');
    const name = file.name;
    if (!name || name.startsWith('/') || name.includes('\\') || name.split('/').includes('..')) throw new Error('XLSX contains an unsafe archive path.');
    if (/vbaProject|externalLinks|connections\.xml|activex|embeddings|customUI/i.test(name) || /worksheets\/.*_rels/i.test(name)) throw new Error('Macro, linked, or embedded workbook content is not supported.');
    if (file.compression !== 0 && file.compression !== 8) throw new Error('XLSX uses an unsupported compression method.');
    if (!Number.isSafeInteger(file.originalSize) || file.originalSize < 0 || file.originalSize > MAX_XLSX_EXPANDED_BYTES) throw new Error('XLSX contains an oversized archive entry.');
    expandedBytes += file.originalSize;
    if (expandedBytes > MAX_XLSX_EXPANDED_BYTES) throw new Error('XLSX expands beyond the 4 MiB safety limit.');
    return name === 'xl/workbook.xml'
      || name === 'xl/_rels/workbook.xml.rels'
      || name === 'xl/sharedStrings.xml'
      || /^xl\/worksheets\/sheet\d+\.xml$/i.test(name)
      || name === '[Content_Types].xml';
  } });
  const workbook = safeXml(strFromU8(files['xl/workbook.xml'] || new Uint8Array()), 'Workbook');
  const relationships = safeXml(strFromU8(files['xl/_rels/workbook.xml.rels'] || new Uint8Array()), 'Workbook relationships');
  if (!workbook || !relationships || /macroEnabled|vbaProject|externalLink/i.test(strFromU8(files['[Content_Types].xml'] || new Uint8Array()))) throw new Error('Choose a standard macro-free XLSX workbook.');
  const sheets = [...workbook.matchAll(/<sheet\b([^>]*)\/?\s*>/gi)].map(match => xmlAttributes(match[1]));
  const visibleSheet = sheets.find(sheet => !['hidden', 'veryHidden'].includes(sheet.state));
  if (!visibleSheet) throw new Error('Workbook has no visible worksheet.');
  const relationshipId = visibleSheet['r:id'];
  const links = [...relationships.matchAll(/<Relationship\b([^>]*)\/?\s*>/gi)].map(match => xmlAttributes(match[1]));
  if (links.some(link => String(link.TargetMode || '').toLowerCase() === 'external')) throw new Error('External workbook links are not supported.');
  const relation = links.find(link => link.Id === relationshipId && link.Type?.endsWith('/worksheet'));
  if (!relation) throw new Error('Workbook worksheet relationship is invalid.');
  const target = relation.Target.replace(/^\//, '');
  const sheetPath = target.startsWith('xl/') ? target : `xl/${target}`;
  if (!/^xl\/worksheets\/sheet\d+\.xml$/i.test(sheetPath)) throw new Error('Workbook worksheet path is unsupported.');
  const sheet = safeXml(strFromU8(files[sheetPath] || new Uint8Array()), 'Worksheet');
  const sharedXml = safeXml(strFromU8(files['xl/sharedStrings.xml'] || new Uint8Array()), 'Shared strings');
  const shared = [...sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi)].map(match => xmlText(match[1], 't'));
  const grid = new Map();
  let maxRow = -1;
  let maxColumn = -1;
  let formulaCells = 0;
  const sheetData = /<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>/i.exec(sheet)?.[1];
  if (!sheetData) throw new Error('Worksheet has no readable cell data.');
  for (const rowMatch of sheetData.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)) {
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/gi)) {
      const attrs = xmlAttributes(cellMatch[1]);
      if (!attrs.r) throw new Error('Worksheet contains a cell without an address.');
      const { row, column } = columnIndex(attrs.r);
      if (row > 100 || column > 11) throw new Error('XLSX exceeds the limit of 100 observations and 12 columns.');
      maxRow = Math.max(maxRow, row);
      maxColumn = Math.max(maxColumn, column);
      if ((maxRow + 1) * (maxColumn + 1) > MAX_XLSX_CELLS) throw new Error('XLSX contains too many cells.');
      const body = cellMatch[2] || '';
      const cached = /<v\b[^>]*>([\s\S]*?)<\/v>/i.exec(body)?.[1];
      const formula = /<f\b[^>]*>([\s\S]*?)<\/f>/i.test(body);
      if (formula) formulaCells += 1;
      let value = '';
      if (formula && cached === undefined) value = '';
      else if (attrs.t === 's') {
        const index = Number(cached);
        if (!Number.isInteger(index) || index < 0 || index >= shared.length) throw new Error('Worksheet references an invalid shared string.');
        value = shared[index];
      } else if (attrs.t === 'inlineStr') value = xmlText(body, 't');
      else if (cached !== undefined) value = decodeXml(cached.replace(/<[^>]*>/g, ''));
      grid.set(`${row}:${column}`, value);
    }
  }
  if (maxRow < 1 || maxColumn < 0) throw new Error('Include a header and at least one observation.');
  const matrix = Array.from({ length: maxRow + 1 }, (_unused, row) => Array.from({ length: maxColumn + 1 }, (_cell, column) => grid.get(`${row}:${column}`) || ''));
  const headers = matrix.shift().map(value => value.trim());
  if (headers.some(header => !header || header.length > 100)) throw new Error('Headers must contain 1 to 100 characters.');
  if (new Set(headers.map(header => header.toLocaleLowerCase())).size !== headers.length) throw new Error('XLSX column headers must be unique.');
  return { headers, rows: matrix, formulaCells, delimiter: null };
}
