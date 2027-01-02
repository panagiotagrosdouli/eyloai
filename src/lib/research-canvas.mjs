export const CLAIM_STATUS = Object.freeze({
  SUPPORTED: 'supported',
  PARTIAL: 'partial',
  CONFLICTING: 'conflicting',
  INSUFFICIENT: 'insufficient',
});

export function normalizeCanvasSnapshot(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return {
    question: typeof value.question === 'string' ? value.question.trim().slice(0, 500) : '',
    selectedPaperIds: Array.isArray(value.selectedPaperIds)
      ? [...new Set(value.selectedPaperIds.map(String).filter(Boolean))].slice(0, 200) : [],
    claims: Array.isArray(value.claims)
      ? value.claims.slice(0, 200).map(claim => {
          try {
            return createEvidenceClaim({
              text: claim?.text,
              status: claim?.status,
              sourceIds: Array.isArray(claim?.sourceIds) ? claim.sourceIds : [],
              pageLinks: Array.isArray(claim?.pageLinks) ? claim.pageLinks : [],
            });
          } catch { return null; }
        }).filter(Boolean) : [],
  };
}

export function createEvidenceClaim(options = {}) {
  const text = options.text;
  const status = options.status || CLAIM_STATUS.INSUFFICIENT;
  const sourceIds = options.sourceIds || [];
  const pageLinks = options.pageLinks || [];
  const claim = String(text || '').replace(/\s+/g, ' ').trim();
  const sources = [...new Set((Array.isArray(sourceIds) ? sourceIds : [])
    .map(value => String(value || '').trim())
    .filter(Boolean))];
  const seenPages = new Set();
  const pages = (Array.isArray(pageLinks) ? pageLinks : [])
    .filter(item => item?.sourceId && item?.page)
    .map(item => ({
      sourceId: String(item.sourceId),
      page: Number(item.page),
      excerpt: String(item.excerpt || '').replace(/\s+/g, ' ').trim().slice(0, 1200),
    }))
    .filter(item => Number.isInteger(item.page) && item.page > 0)
    .filter(item => {
      const key = `${item.sourceId}:${item.page}`;
      if (seenPages.has(key)) return false;
      seenPages.add(key);
      return true;
    });
  const safeStatus = Object.values(CLAIM_STATUS).includes(status) ? status : CLAIM_STATUS.INSUFFICIENT;
  if (!claim) throw new Error('A claim must contain text.');
  if (safeStatus !== CLAIM_STATUS.INSUFFICIENT && !sources.length) {
    throw new Error('Supported and conflicting claims require at least one source.');
  }
  return { text: claim, status: safeStatus, sourceIds: sources, pageLinks: pages };
}

export function buildCanvasOutline({ question, papers = [], claims = [] }) {
  const researchQuestion = String(question || '').replace(/\s+/g, ' ').trim();
  if (!researchQuestion) throw new Error('A research question is required.');
  const paperById = new Map(papers
    .filter(paper => paper?.id)
    .map(paper => [String(paper.id), paper]));
  const accepted = (Array.isArray(claims) ? claims : []).map(claim => {
    const sourceIds = claim.sourceIds.filter(id => paperById.has(id));
    const pageLinks = claim.pageLinks.filter(link => paperById.has(link.sourceId));
    const status = sourceIds.length ? claim.status : CLAIM_STATUS.INSUFFICIENT;
    return createEvidenceClaim({ ...claim, status, sourceIds, pageLinks });
  }).filter(claim => claim.status !== CLAIM_STATUS.INSUFFICIENT || claim.text);
  const sourceSupportedClaims = accepted.filter(claim =>
    claim.sourceIds.length > 0 && claim.status !== CLAIM_STATUS.INSUFFICIENT);

  const lines = [
    '# Evidence-linked research draft',
    '',
    '## Research question',
    '',
    researchQuestion,
    '',
    '## Abstract',
    '',
    sourceSupportedClaims.length
      ? 'This preliminary synthesis is constrained to the recorded sources below. Every claim requires researcher verification against the original publication.'
      : 'No source-supported claims have been added. Insufficient evidence is recorded rather than inferred.',
    '',
    '## Introduction',
    '',
    sourceSupportedClaims.length ? '### Recorded evidence' : 'No source-supported introduction claim is available.',
    '',
  ];

  for (const claim of accepted) {
    lines.push(`- [${claim.status.toUpperCase()}] ${claim.text}`);
    if (claim.pageLinks.length) {
      for (const link of claim.pageLinks) {
        const paper = paperById.get(link.sourceId);
        lines.push(`  - Source: ${paper?.title || 'Recorded publication'}, page ${link.page}${link.excerpt ? ` — “${link.excerpt}”` : ''}`);
      }
    } else if (claim.sourceIds.length) {
      lines.push(`  - Sources: ${claim.sourceIds.map(id => paperById.get(id)?.title || id).join('; ')}`);
    } else {
      lines.push('  - Evidence: No source found.');
    }
  }

  lines.push(
    '',
    '## Findings',
    '',
    accepted.filter(claim => claim.status !== CLAIM_STATUS.INSUFFICIENT).length
      ? 'Review the recorded claims and source links above before expanding this section.'
      : 'No findings can be reported because no source-supported claims were recorded.',
    '',
    '## Limitations',
    '',
    '- Evidence coverage is limited to selected publications and any verified PDF page excerpts.',
    '- Absence of a finding in retrieved sources does not prove that no evidence exists.',
    '- AI-generated structure does not independently verify publication findings.',
    '',
    '## Conclusion',
    '',
    accepted.some(claim => claim.sourceIds.length > 0 && claim.status !== CLAIM_STATUS.INSUFFICIENT)
      ? 'Supported claims are listed above and must be checked against the original sources.'
      : 'No sufficient evidence was found for a supportable conclusion.',
    '',
    '## Bibliography',
    '',
  );

  for (const paper of papers.slice(0, 200)) {
    const authors = String(paper.authors || 'Authors unavailable');
    const year = String(paper.year || 'Year unavailable');
    const title = String(paper.title || 'Title unavailable');
    const url = String(paper.url || '').trim();
    lines.push(`- ${authors} (${year}). ${title}.${paper.doi ? ` DOI: ${paper.doi}` : ''}${url ? ` ${url}` : ''}`);
  }

  return lines.join('\n');
}
