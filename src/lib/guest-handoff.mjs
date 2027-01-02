// Papers a visitor picked before having an account. Guest work normally lives
// in one tab, and the confirmation email opens another, so it would be lost.
// It is written only when the visitor chooses to sign up with it, lasts one day
// and is offered, never added silently, to whoever signs in on this browser.
const KEY = 'eylo:guest-handoff:v1';
const LIFETIME_MS = 24 * 60 * 60 * 1000;
const MAX_PAPERS = 20;
const text = (value, limit) => (typeof value === 'string' ? value.trim().slice(0, limit) : '');
const usable = paper => Boolean(paper && typeof paper === 'object' && text(paper.title, 1000) && (paper.doi || paper.id || paper.url));

/** @param {Storage} storage @param {{query?: string, papers?: any[]}} work */
export function writeGuestHandoff(storage, { query, papers }, now = Date.now()) {
  const kept = (Array.isArray(papers) ? papers : []).filter(usable).slice(0, MAX_PAPERS);
  if (!kept.length) return false;
  try {
    storage.setItem(KEY, JSON.stringify({ version: 1, savedAt: now, query: text(query, 500), papers: kept }));
    return true;
  } catch { return false; }
}

/** @param {Storage} storage */
export function readGuestHandoff(storage, now = Date.now()) {
  try {
    const value = JSON.parse(storage.getItem(KEY) || 'null');
    const age = now - value?.savedAt;
    const papers = Array.isArray(value?.papers) ? value.papers.filter(usable).slice(0, MAX_PAPERS) : [];
    if (value?.version === 1 && age >= 0 && age < LIFETIME_MS && papers.length) return { query: text(value.query, 500), papers };
    if (value) storage.removeItem(KEY);
  } catch { /* Unreadable storage holds nothing to offer. */ }
  return null;
}

/** @param {Storage} storage */
export function clearGuestHandoff(storage) {
  try { storage.removeItem(KEY); } catch { /* Nothing was kept. */ }
}

/**
 * One project with the visitor's question and papers. Saving a paper twice
 * returns the same record, so a retry with the same project is safe.
 */
export async function saveGuestHandoff({ work, project = null, createProject, savePaper, onProject = (/** @type {any} */ _project) => {} }) {
  const title = work.query || work.papers[0].title.slice(0, 160);
  const target = project || await createProject({ title, goal: work.query, status: 'active' });
  onProject(target);
  let saved = 0, elsewhere = 0;
  const failed = [];
  for (const paper of work.papers) {
    try { await savePaper(paper, target); saved += 1; }
    catch (error) {
      if (error?.code === 'PAPER_PROJECT_CONFLICT') elsewhere += 1;
      else failed.push(paper);
    }
  }
  return { project: target, saved, elsewhere, failed };
}
