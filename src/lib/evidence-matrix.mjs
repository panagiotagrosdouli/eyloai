const NOTE_FIELDS = [
  ['study_design', 'Study design'],
  ['dataset', 'Dataset'],
  ['findings', 'Findings'],
  ['limitations', 'Limitations'],
];

export { NOTE_FIELDS };

// Preserve existing string and integer IDs without coercing arrays, objects,
// booleans or missing values into another paper's identifier.
function paperId(value) {
  if (typeof value === 'string') return value.trim() ? value : null;
  return Number.isSafeInteger(value) ? String(value) : null;
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function getEvidenceMatrixRows(papers, selectedPaperIds, annotations = {}) {
  if (!Array.isArray(papers) || !Array.isArray(selectedPaperIds)) return [];
  const selected = new Set(selectedPaperIds.map(paperId).filter(id => id !== null));
  return papers
    .filter(paper => record(paper) && paperId(paper.id) !== null && selected.has(paperId(paper.id)))
    .map(paper => {
      const id = paperId(paper.id);
      const note = record(annotations) && Object.hasOwn(annotations, id) ? annotations[id] : null;
      return {
        paper,
        notes: Object.fromEntries(NOTE_FIELDS.map(([field]) => [
          field,
          record(note) && Object.hasOwn(note, field) && typeof note[field] === 'string' ? note[field] : '',
        ])),
      };
    });
}

function csvCell(value) {
  let text = value == null || value === '' ? 'Not recorded' : String(value);
  // Protect CSV exports opened in spreadsheet software from formula execution.
  if (/^[\s\uFEFF]*[=+@\-\t\r]/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function exportEvidenceMatrixCsv(rows) {
  const headers = ['Title', 'Authors', 'Year', 'Source', ...NOTE_FIELDS.map(([, label]) => `${label} (researcher note)`)];
  const records = (Array.isArray(rows) ? rows : []).filter(row => record(row) && record(row.paper)).map(({ paper, notes }) => [
    paper?.title,
    paper?.authors,
    paper?.year,
    paper?.url,
    ...NOTE_FIELDS.map(([field]) => record(notes) && Object.hasOwn(notes, field) && typeof notes[field] === 'string' ? notes[field] : ''),
  ]);
  return [headers, ...records].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
