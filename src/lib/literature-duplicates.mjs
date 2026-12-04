// Recorded DOI equality is a review signal, not proof of study equivalence.
export function normalizeLiteratureDoi(value) {
  if (typeof value !== 'string' || value.length > 2048) return '';
  const raw = value.trim().replace(/^doi:\s*/i, '').replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  return /^10\.\d{4,9}\/[^\s\u0000-\u001f\u007f]+$/u.test(raw) ? raw.toLowerCase() : '';
}

export function findLiteratureDuplicateCandidates(papers) {
  const groups = new Map();
  for (const paper of Array.isArray(papers) ? papers : []) {
    if (!paper || typeof paper.id !== 'string' || !paper.id) continue;
    const doi = normalizeLiteratureDoi(paper.doi) ||
      (!paper.doi && /^https?:\/\/(?:dx\.)?doi\.org\//i.test(String(paper.url || '').trim()) ? normalizeLiteratureDoi(paper.url) : '');
    if (!doi) continue;
    if (!groups.has(doi)) groups.set(doi, new Map());
    groups.get(doi).set(paper.id, { id: paper.id, title: paper.title, url: paper.url });
  }
  return [...groups].filter(([, records]) => records.size > 1)
    .map(([doi, records]) => ({ doi, papers: [...records.values()] }));
}
