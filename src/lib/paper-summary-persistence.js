import { normalizeDoi } from './citation-verification.mjs';
import { isSafeLiteratureSourceUrl } from './literature-review-protocol.mjs';

function stablePaperSourceId(paper) {
  const title = typeof paper?.title === 'string' ? paper.title.trim() : '';
  const explicit = [paper?.source_id, paper?.id].find(value =>
    typeof value === 'string' && value.trim() && value === value.trim() && value !== title);
  if (explicit) return explicit;
  const doi = typeof paper?.doi === 'string' ? normalizeDoi(paper.doi) : '';
  if (doi) return `doi:${doi}`;
  if (typeof paper?.url === 'string' && isSafeLiteratureSourceUrl(paper.url)) return paper.url.trim();
  return '';
}

function verifiedReceipt(row, { ownerId, sourceId, projectId, entityId, summary }) {
  if (!row || typeof row.id !== 'string' || !row.id.trim()
    || row.user_id !== ownerId || row.source_id !== sourceId
    || (entityId !== undefined && row.id !== entityId)
    || (row.project_id ?? '') !== projectId
    || typeof row.updated_date !== 'string' || !Number.isFinite(Date.parse(row.updated_date))
    || !row.eyra_summary || typeof row.eyra_summary !== 'object'
    || canonicalJson(row.eyra_summary) !== canonicalJson(summary)) {
    throw new Error('The saved publication confirmation could not be verified. Reload the Library before retrying.');
  }
  return row;
}

function canonicalJson(input) {
  return JSON.stringify(input, (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value);
}

export async function savePaperSummary({ entities, paper, sourceText, summary, projectId = '', ownerId }) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) throw new Error('Sign in before saving a paper summary.');
  if (paper?.user_id != null && paper.user_id !== ownerId) throw new Error('The signed-in account changed. Reload this publication.');
  if (typeof projectId !== 'string') throw new TypeError('Invalid project identity.');
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) throw new TypeError('A structured paper summary is required.');
  if (typeof paper?.title !== 'string' || !paper.title.trim()) throw new Error('This paper has incomplete bibliographic metadata.');
  const sourceId = stablePaperSourceId(paper);
  if (!sourceId) throw new Error('This paper has no stable identifier to save.');

  // A failed lookup is not equivalent to an empty result. Creating after a
  // read failure can silently add a duplicate to the user's Library.
  const matches = await entities.SavedPaper.filter({ source_id: sourceId }, '-created_date', 2, ownerId);
  if (!Array.isArray(matches) || matches.some(record => !record || record.source_id !== sourceId || record.user_id !== ownerId || typeof record.id !== 'string' || !record.id.trim())) {
    throw new Error('The saved publication lookup could not be verified.');
  }
  if (matches.length > 1) throw new Error('Multiple saved publications have the same identifier. Resolve the duplicate records before saving.');
  const existing = matches[0];
  const doi = typeof paper.doi === 'string' ? normalizeDoi(paper.doi) : '';
  const existingDoi = typeof existing?.doi === 'string' ? normalizeDoi(existing.doi) : '';
  if (doi && existingDoi && doi !== existingDoi) throw new Error('The saved publication has a conflicting DOI. Review the source identity before saving.');
  const savedRecord = {
    source_id: sourceId,
    title: paper.title,
    authors: paper.authors || '',
    doi: paper.doi || '',
    year: paper.year || null,
    url: typeof paper.url === 'string' && isSafeLiteratureSourceUrl(paper.url) ? paper.url : '',
    summary: sourceText,
    eyra_summary: summary,
  };

  if (existing) {
    if (projectId && existing.project_id && existing.project_id !== projectId) {
      throw new Error('This publication is already linked to another project. Its summary and association were not changed.');
    }
    // The association check above is valid only for this exact version. A
    // concurrent link, summary edit, or deletion must fail rather than overwrite.
    if (typeof existing.updated_date !== 'string' || !Number.isFinite(Date.parse(existing.updated_date))) {
      throw new Error('Reload the saved publication before changing its summary.');
    }
    const saved = await entities.SavedPaper.updateIfUnchanged(existing.id, {
      eyra_summary: summary,
      ...(projectId ? { project_id: projectId } : {}),
    }, existing.updated_date, ownerId);
    return verifiedReceipt(saved, {
      ownerId, sourceId, entityId: existing.id, projectId: projectId || (existing.project_id ?? ''), summary,
    });
  }
  const created = await entities.SavedPaper.create({
    ...savedRecord,
    ...(projectId ? { project_id: projectId } : {}),
  }, ownerId);
  return verifiedReceipt(created, { ownerId, sourceId, projectId, entityId: undefined, summary });
}
