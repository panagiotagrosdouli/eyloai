// The researcher's own judgement and note per source, kept inside the project's
// existing evidence_matrix.annotations so no schema change is needed.
export const SOURCE_STANCES = Object.freeze([
  { id: 'supports', label: 'Supports' },
  { id: 'challenges', label: 'Challenges' },
  { id: 'context', label: 'Background' },
  { id: 'unsure', label: 'Not sure yet' },
]);

export function sourceStance(annotations, id) {
  const value = annotations && Object.hasOwn(annotations, id) ? annotations[id]?.stance : '';
  return SOURCE_STANCES.some(option => option.id === value) ? value : '';
}

/** A new matrix with one source's annotation changed and everything else kept. */
export function withSourceAnnotation(matrix, id, patch, now = new Date().toISOString()) {
  const base = matrix && typeof matrix === 'object' && !Array.isArray(matrix) ? matrix : {};
  return {
    ...base,
    annotations: { ...base.annotations, [id]: { ...base.annotations?.[id], ...patch } },
    updated_at: now,
  };
}

export function citationText(paper) {
  const clean = value => String(value ?? '').trim().replace(/\.+$/, '');
  return [
    clean(paper?.authors),
    paper?.year ? `(${clean(paper.year)})` : '',
    clean(paper?.title) || 'Untitled paper',
    paper?.doi ? `https://doi.org/${clean(paper.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')}` : clean(paper?.url),
  ].filter(Boolean).join('. ');
}
