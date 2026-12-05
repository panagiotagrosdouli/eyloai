export const RESEARCH_GAP_PAPER_PAGE_SIZE = 100;

/** Append a page without duplicating stable saved-paper identities. */
export function mergeResearchGapPaperPages(existing, incoming) {
  const merged = [];
  const seen = new Set();
  for (const paper of [...(Array.isArray(existing) ? existing : []), ...(Array.isArray(incoming) ? incoming : [])]) {
    const id = String(paper?.id || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    merged.push(paper);
  }
  return merged;
}
