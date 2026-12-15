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

export async function savePaperSummary({ entities, paper, sourceText, summary, projectId = '' }) {
  if (typeof paper?.title !== 'string' || !paper.title.trim()) throw new Error('This paper has incomplete bibliographic metadata.');
  const sourceId = stablePaperSourceId(paper);
  if (!sourceId) throw new Error('This paper has no stable identifier to save.');

  // A failed lookup is not equivalent to an empty result. Creating after a
  // read failure can silently add a duplicate to the user's Library.
  const matches = await entities.SavedPaper.filter({ source_id: sourceId }, '-created_date', 2);
  if (!Array.isArray(matches) || matches.some(record => !record || record.source_id !== sourceId || typeof record.id !== 'string' || !record.id.trim())) {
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
    return entities.SavedPaper.update(existing.id, {
      eyra_summary: summary,
      ...(projectId ? { project_id: projectId } : {}),
    });
  }
  return entities.SavedPaper.create({
    ...savedRecord,
    ...(projectId ? { project_id: projectId } : {}),
  });
}
