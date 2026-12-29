import { matchesJson } from './atomic-rpc-receipts.mjs';
import { safeResearchSourceUrl } from './research-source-url.mjs';
// Project-owned records use the existing projects.data contract and project CAS.
export const RESEARCH_WORKSPACES = {
  journal: { title: 'Research Journal', key: 'research_journal', singular: 'entry', statuses: ['recorded', 'follow_up', 'resolved'], description: 'Keep dated observations, interpretations and next steps together.', fields: [['observation', 'Observation', 6000, true], ['interpretation', 'Interpretation and uncertainty', 4000], ['next_step', 'Next step', 2000]] },
  experiments: { title: 'Experiment Lab', key: 'experiment_records', singular: 'experiment', statuses: ['planned', 'running', 'completed', 'stopped'], description: 'Plan an experiment and record methods, results and limitations. Results are entered by you; EYLO does not execute experiments.', fields: [['hypothesis', 'Hypothesis', 2000, true], ['method', 'Method and analysis plan', 6000, true], ['result', 'Observed result', 6000], ['limitations', 'Limitations and deviations', 4000]] },
  publications: { title: 'Publication Tracker', key: 'publication_records', singular: 'publication', statuses: ['draft', 'submitted', 'revision', 'accepted', 'published', 'withdrawn', 'rejected'], description: 'Track your manuscripts, venues and next deadlines. Statuses are self-reported, not verified publisher decisions.', fields: [['venue', 'Journal or venue', 500, true], ['reference', 'Submission reference or DOI', 500], ['next_step', 'Next action', 2000], ['notes', 'Decision and revision notes', 6000]] },
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const text = value => typeof value === 'string' ? value.trim() : '';
// The user's calendar date; toISOString() would report the UTC date.
function localToday(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

export function createResearchRecord(kind, id = crypto.randomUUID(), today = localToday()) {
  const config = Object.hasOwn(RESEARCH_WORKSPACES, kind) ? RESEARCH_WORKSPACES[kind] : null;
  if (!config) throw new Error('Unknown research workspace.');
  return { version: 1, id, title: '', date: today, due_date: '', status: config.statuses[0], source_url: '', ...Object.fromEntries(config.fields.map(([key]) => [key, ''])) };
}
export function validateResearchRecord(kind, record) {
  const config = Object.hasOwn(RESEARCH_WORKSPACES, kind) ? RESEARCH_WORKSPACES[kind] : null;
  if (!config || !record || typeof record !== 'object' || Array.isArray(record)) throw new Error('Unsupported research record.');
  if (record.version !== 1 || typeof record.id !== 'string' || !uuid.test(record.id)) throw new Error('Unsupported record version or identifier.');
  const fields = [['title', 'Title', 160, true], ['source_url', 'Source URL', 1500], ...config.fields];
  for (const [key, label, max, required] of fields) {
    if (typeof record[key] !== 'string' || record[key].length > Number(max) || (required && !text(record[key]))) throw new Error(`${label} is required or exceeds its supported length.`);
  }
  if (!config.statuses.includes(record.status) || !date(record.date) || (record.due_date !== '' && !date(record.due_date))) throw new Error('Choose a supported status and valid calendar dates.');
  if (record.source_url) {
    let url;
    try { url = new URL(record.source_url); } catch { throw new Error('Use a complete HTTPS source URL.'); }
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use an HTTPS source URL without embedded credentials.');
  }
  if (kind === 'experiments' && record.status === 'completed' && !text(record.result)) throw new Error('Record the observed result before completing an experiment.');
  if (kind === 'publications' && record.status === 'published' && !text(record.reference) && !text(record.source_url)) throw new Error('Add a DOI, submission reference or source URL for a published record.');
  return record;
}
export function readResearchRecords(kind, project) {
  const config = Object.hasOwn(RESEARCH_WORKSPACES, kind) ? RESEARCH_WORKSPACES[kind] : null;
  if (!config) throw new Error('Unknown research workspace.');
  const rows = project[config.key] ?? [];
  if (!Array.isArray(rows) || rows.length > 100) throw new Error('Saved research records have an unsupported format or exceed the 100-record limit.');
  const ids = new Set();
  for (const row of rows) {
    validateResearchRecord(kind, row);
    const identity = row.id.toLowerCase();
    if (ids.has(identity)) throw new Error('Saved research records contain duplicate identifiers.');
    ids.add(identity);
  }
  if (new TextEncoder().encode(JSON.stringify(rows)).length > 262144) throw new Error('Saved records exceed the 256 KiB workspace budget.');
  return rows;
}
/** Navigation uses the shared strict URL boundary, without inventing a DOI fallback. */
export function researchRecordSourceLink(record) {
  return safeResearchSourceUrl({ url: record?.source_url });
}

export function researchRecordPatch(kind, project, record, remove = false) {
  const rows = readResearchRecords(kind, project);
  validateResearchRecord(kind, record);
  // Legacy records remain readable and removable; new/edited records must
  // provide an unambiguous link before it can be persisted.
  if (!remove && record.source_url && !researchRecordSourceLink(record)) {
    throw new Error('Use an unambiguous HTTPS source URL or clear the source field.');
  }
  const exists = rows.some(row => row.id === record.id);
  if (!exists && rows.some(row => row.id.toLowerCase() === record.id.toLowerCase())) {
    throw new Error('Record identifier conflicts with a saved record. Reload the project.');
  }
  if (remove && !exists) throw new Error('This record no longer exists. Reload the project.');
  const next = remove ? rows.filter(row => row.id !== record.id) : exists ? rows.map(row => row.id === record.id ? record : row) : [...rows, record];
  if (next.length > 100) throw new Error('This project supports at most 100 records in each research workspace.');
  readResearchRecords(kind, { [RESEARCH_WORKSPACES[kind].key]: next });
  return { [RESEARCH_WORKSPACES[kind].key]: next };
}
export function importResearchRecords(kind, project, payload) {
  const config = Object.hasOwn(RESEARCH_WORKSPACES, kind) ? RESEARCH_WORKSPACES[kind] : null;
  if (!config || !project?.id) throw new Error('Unsupported research import target.');
  let snapshot;
  try {
    snapshot = typeof payload === 'string' ? JSON.parse(payload) : payload;
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) ||
      snapshot.format !== 'eylo-project-research-records' || snapshot.version !== 1 ||
      snapshot.workspace !== kind || snapshot.project?.id !== project.id ||
      !Array.isArray(snapshot.records)) {
    throw new Error('This snapshot does not match the selected research workspace and project.');
  }
  const incoming = snapshot.records.map(record => {
    validateResearchRecord(kind, record);
    if (record.source_url && !researchRecordSourceLink(record)) {
      throw new Error('The import contains an ambiguous source URL.');
    }
    return record;
  });
  const imported = { [config.key]: incoming };
  readResearchRecords(kind, imported);
  const current = readResearchRecords(kind, project);
  const ids = new Set(current.map(record => record.id.toLowerCase()));
  if (incoming.some(record => ids.has(record.id.toLowerCase()))) {
    throw new Error('The import contains a record already saved in this project.');
  }
  const next = [...current, ...incoming];
  if (next.length > 100) throw new Error('This project supports at most 100 records in each research workspace.');
  readResearchRecords(kind, { [config.key]: next });
  return { [config.key]: next };
}

export function exportResearchRecords(kind, project) {
  return { format: 'eylo-project-research-records', version: 1, workspace: kind, project: { id: project.id, title: project.title }, records: readResearchRecords(kind, project), disclosure: 'Private user-entered records. Source links and publication statuses are not independently verified. This is a portable snapshot, not an immutable audit trail or proof of reproducibility.' };
}

// Compare the original edit target, including metadata, after a conflict reload.
// A deleted record must never silently become an insert.
export function researchDraftChanged(rows, id, baseline) {
  return !matchesJson(rows.find(row => row.id === id) || null, baseline);
}

export function verifiedResearchWrite(kind, original, ownerId, patch, saved) {
  const expected = readResearchRecords(kind, patch);
  const key = RESEARCH_WORKSPACES[kind].key;
  if (!ownerId || !original?.id || original.user_id !== ownerId ||
      saved?.id !== original.id || saved.user_id !== ownerId ||
      !Number.isFinite(Date.parse(saved.updated_date)) || saved.updated_date === original.updated_date ||
      !Object.hasOwn(patch, key) || !matchesJson(saved[key], expected)) {
    throw new Error('Save could not be confirmed. Reload the latest project before retrying.');
  }
  return readResearchRecords(kind, saved);
}

/** Inventory of user-recorded deadlines, using a supplied UTC calendar date. No reminder is scheduled. */
export function researchDeadlineInventory(kind, project, today = new Date().toISOString().slice(0, 10)) {
  if (!date(today)) throw new Error('Invalid reference calendar date.');
  const rows = readResearchRecords(kind, project);
  const closed = new Set(kind === 'publications' ? ['published', 'withdrawn', 'rejected'] : kind === 'experiments' ? ['completed','stopped'] : ['resolved']);
  const active = rows.filter(row => !closed.has(row.status));
  const reference = Date.parse(today);
  const deadlines = active.filter(row => row.due_date).map(row => ({
    id: row.id, title: row.title, dueDate: row.due_date, days: (Date.parse(row.due_date) - reference) / 86400000,
  })).sort((a,b) => a.days - b.days || a.id.localeCompare(b.id));
  return { today, overdue: deadlines.filter(row => row.days < 0), upcoming: deadlines.filter(row => row.days >= 0),
    withoutDeadline: active.filter(row => !row.due_date).length, closedRecords: rows.length - active.length };
}
