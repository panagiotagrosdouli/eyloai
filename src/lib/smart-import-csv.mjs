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
  return { version: 1, title: 'Imported workbook', headers: labels.map(label => label.trim()), rows: parsed.rows.map(row => [...row]) };
}
