const MAX_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 500;
const MAX_CELL = 100_000;

export function parseSmartImportCsv(input) {
  if (typeof input !== 'string' || new TextEncoder().encode(input).byteLength > MAX_BYTES) {
    throw new Error('Choose a CSV file no larger than 2 MB.');
  }
  const source = input.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell.length === 0) quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell); cell = '';
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
      if (rows.length > MAX_ROWS + 1) throw new Error(`CSV import is limited to ${MAX_ROWS} data rows.`);
    } else cell += char;
    if (cell.length > MAX_CELL) throw new Error('A CSV cell exceeds the supported size.');
  }
  if (quoted) throw new Error('The CSV contains an unterminated quoted field.');
  row.push(cell);
  if (row.some(value => value.trim())) rows.push(row);
  if (rows.length < 2) throw new Error('Include a header row and at least one data row.');
  if (rows.length > MAX_ROWS + 1) throw new Error(`CSV import is limited to ${MAX_ROWS} data rows.`);
  const headers = rows.shift().map((value, index) => {
    const header = value.trim().slice(0, 100);
    if (!header) throw new Error(`CSV column ${index + 1} needs a header.`);
    return header;
  });
  if (new Set(headers.map(value => value.toLowerCase())).size !== headers.length) {
    throw new Error('CSV column headers must be unique.');
  }
  const data = rows.map((values, rowIndex) => {
    if (values.length !== headers.length) throw new Error(`CSV row ${rowIndex + 2} has a different number of columns.`);
    return Object.fromEntries(headers.map((header, index) => [header, values[index]]));
  });
  return { headers, rows: data };
}

export function mapSmartImportNotes({ headers, rows, mapping, projectId = '' }, existing = []) {
  const headerSet = new Set(headers);
  for (const field of ['title', 'content', 'tags']) {
    if (mapping[field] && !headerSet.has(mapping[field])) throw new Error(`The selected ${field} column is not in this CSV.`);
  }
  if (!mapping.title || !mapping.content) throw new Error('Map both a title column and a content column.');
  const existingKeys = new Set(existing.map(note => `${String(note.title || '').trim().toLowerCase()}\0${String(note.content || '').trim()}`));
  return rows.map((row, index) => {
    const title = String(row[mapping.title] || '').trim();
    const content = String(row[mapping.content] || '');
    const tags = mapping.tags ? String(row[mapping.tags] || '').split(/[;,]/).map(tag => tag.trim()).filter(Boolean) : [];
    const key = `${title.toLowerCase()}\0${content.trim()}`;
    const errors = [];
    if (!title) errors.push('Title is empty.');
    if (title.length > 200) errors.push('Title exceeds 200 characters.');
    if (content.length > 100_000) errors.push('Content exceeds 100,000 characters.');
    if (tags.length > 30 || tags.some(tag => tag.length > 40)) errors.push('Tags exceed the supported limits.');
    if (!errors.length && existingKeys.has(key)) errors.push('An identical note already exists.');
    if (!errors.length) existingKeys.add(key);
    return { rowNumber: index + 2, title, content, tags, project_id: projectId || '', errors };
  });
}
