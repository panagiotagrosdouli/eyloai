import { CLAIM_SUPPORT_LABELS, EVIDENCE_SCOPES } from './scientific-evaluation.mjs';

export const SCIENTIFIC_ARTIFACTS = Object.freeze([
  { key: 'evidence_matrix', label: 'Evidence Matrix' },
  { key: 'literature_review', label: 'Literature Review' },
  { key: 'research_proposal', label: 'Academic Proposal' },
  { key: 'research_methodology', label: 'Methodology' },
  { key: 'grant_proposal', label: 'Grant Proposal' },
]);

const text = value => typeof value === 'string' ? value.trim() : '';
function sourceIdentity(item) {
  const value = item && typeof item === 'object' && !Array.isArray(item) && Object.hasOwn(item, 'id') ? item.id : item;
  if (typeof value === 'string') return value && value === value.trim() ? value : '';
  return typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : '';
}
const sourceIds = value => Array.isArray(value) ? [...new Set(value.map(sourceIdentity).filter(Boolean))] : [];
const stableId = (kind, binding, index) => {
  const input = JSON.stringify([kind, binding, index]);
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) hash = Math.imul(hash ^ input.charCodeAt(i), 16777619);
  return `${kind}:v2:${(hash >>> 0).toString(16)}`;
};

function claimRows(artifact, artifactKey) {
  if (!artifact || typeof artifact !== 'object') return [];
  if (artifactKey === 'evidence_matrix' && Array.isArray(artifact.ai_draft?.rows)) {
    return artifact.ai_draft.rows.flatMap(row => ['study_design', 'dataset', 'findings', 'limitations'].map(field => ({
      text: text(row[field]), sources: sourceIds([row.paper_id]), scope: row.evidence_scope || 'metadata_only',
    })).filter(item => item.text && !/^not reported in the available record\.?$/i.test(item.text)));
  }
  if (artifactKey === 'research_methodology') {
    const topics = artifact.edited_topics || artifact.ai_draft?.topics || {};
    return Object.values(topics).flatMap(topic => Array.isArray(topic?.claims) ? topic.claims.map(claim => ({ text: text(claim.text), sources: sourceIds(claim.source_ids), scope: claim.evidence_scope || 'metadata_only' })) : []);
  }
  if (artifactKey === 'research_proposal') {
    const collections = [artifact.edited_sections || artifact.ai_draft?.sections || artifact.draft?.sections || artifact.sections, artifact.edited_methodology || artifact.ai_draft?.methodology_plan];
    return collections.flatMap(collection => Array.isArray(collection)
      ? collection.flatMap(section => Array.isArray(section?.claims) ? section.claims.map(claim => ({ text: text(claim.text), sources: sourceIds(claim.source_ids), scope: claim.evidence_scope || 'metadata_only' })) : [])
      : collection && typeof collection === 'object' ? Object.values(collection).flatMap(section => Array.isArray(section?.claims) ? section.claims.map(claim => ({ text: text(claim.text), sources: sourceIds(claim.source_ids), scope: claim.evidence_scope || 'metadata_only' })) : []) : []);
  }
  const sections = artifact.edited_sections || artifact.ai_draft?.sections || artifact.draft?.sections || artifact.sections || artifact.review?.sections;
  if (Array.isArray(sections)) return sections.flatMap(section => Array.isArray(section.claims)
    ? section.claims.map(claim => ({ text: text(claim.text), sources: sourceIds(claim.source_ids), scope: claim.evidence_scope || 'metadata_only' }))
    : [{ text: text(section.content || section.text || section.summary), sources: sourceIds(section.source_ids || section.source_ids_used || section.citations), scope: section.evidence_scope || 'metadata_only' }]);
  if (Array.isArray(artifact.rows)) return artifact.rows.map(row => ({ text: text(row.claim || row.finding || row.statement || row.summary), sources: sourceIds(row.source_ids || [row.paper_id]), scope: row.evidence_scope || 'metadata_only' }));
  return [];
}

/** Build a private review view from saved project artifacts; no support is inferred from IDs. */
export function collectScientificReviewItems(project = {}) {
  const saved = project.scientific_quality_review && typeof project.scientific_quality_review === 'object' ? project.scientific_quality_review : {};
  return SCIENTIFIC_ARTIFACTS.flatMap(({ key, label }) => {
    const rows = claimRows(project[key], key);
    return rows.filter(row => row.text).map((row, index) => {
      const scope = EVIDENCE_SCOPES.includes(row.scope) ? row.scope : 'metadata_only';
      const binding = JSON.stringify([key, row.text, [...row.sources].sort(), scope, index]);
      const id = stableId(key, binding, index);
      const candidate = saved[id];
      // A hash is an index, not proof of identity. Check the full binding too.
      const review = candidate?.claim_binding === binding ? candidate : {};
      const missingSources = row.sources.length === 0;
      return {
        id, artifact_key: key, artifact_label: label, claim: row.text, claim_binding: binding,
        source_ids: row.sources, recorded_evidence_scope: scope,
        // Source availability is not a record of human inspection.
        evidence_scope: EVIDENCE_SCOPES.includes(review.evidence_scope) ? review.evidence_scope : 'none',
        automated_findings: [
          ...(missingSources ? ['No linked source identifiers were recorded for this claim.'] : []),
          ...(scope === 'metadata_only' ? ['Only bibliographic metadata is recorded; semantic support has not been established.'] : []),
        ],
        assessment: CLAIM_SUPPORT_LABELS.includes(review.assessment) ? review.assessment : 'not_yet_reviewed',
        annotation: text(review.annotation).slice(0, 2000),
        limitation: text(review.limitation).slice(0, 1000),
        reviewed_at: text(review.reviewed_at),
      };
    });
  });
}

export function updateScientificReview(project, itemId, update, { now = new Date().toISOString() } = {}) {
  const matches = collectScientificReviewItems(project).filter(entry => entry.id === itemId);
  const item = matches.length === 1 ? matches[0] : null;
  if (!item) throw new Error('The reviewed research claim is no longer present. Reload before saving.');
  if (update?.claim_binding !== undefined && update.claim_binding !== item.claim_binding) throw new Error('The reviewed research claim changed. Reload before saving.');
  for (const [field, limit] of /** @type {const} */ ([['annotation', 2000], ['limitation', 1000]])) {
    if (update?.[field] !== undefined && (typeof update[field] !== 'string' || update[field].length > limit)) throw new Error('Invalid or oversized reviewer ' + field + '.');
  }
  if (typeof now !== 'string' || !Number.isFinite(Date.parse(now))) throw new Error('Invalid review timestamp.');
  const assessment = update?.assessment === undefined ? item.assessment : update.assessment;
  if (!CLAIM_SUPPORT_LABELS.includes(assessment)) throw new Error('Choose a supported scientific review state.');
  const evidenceScope = update?.evidence_scope === undefined ? item.evidence_scope : update.evidence_scope;
  if (!EVIDENCE_SCOPES.includes(evidenceScope)) throw new Error('Choose a valid evidence access state.');
  if (['supported_by_inspected_evidence', 'partially_supported', 'unsupported', 'contradicted'].includes(assessment)
    && !['abstract_only', 'full_text', 'official_call'].includes(evidenceScope)) {
    throw new Error('A semantic verdict requires recorded inspection of an abstract, full text or official call.');
  }
  const current = project.scientific_quality_review && typeof project.scientific_quality_review === 'object' ? project.scientific_quality_review : {};
  if (current[itemId] && current[itemId].claim_binding !== item.claim_binding) throw new Error('A conflicting review identity is already stored. No review was overwritten.');
  return {
    ...current,
    [itemId]: {
      assessment,
      annotation: text(update?.annotation).slice(0, 2000),
      limitation: text(update?.limitation).slice(0, 1000),
      reviewed_at: assessment === 'not_yet_reviewed' ? '' : now,
      artifact_key: item.artifact_key,
      claim_binding: item.claim_binding,
      source_ids: item.source_ids,
      evidence_scope: evidenceScope,
    },
  };
}

/** JSONB may reorder object keys, so compare canonical values rather than insertion order. */
export function verifyScientificReviewReceipt(saved, projectId, intended) {
  const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key,stable(value[key])])) : value;
  if (saved?.id !== projectId || !projectId || typeof saved.updated_date !== 'string' || !Number.isFinite(Date.parse(saved.updated_date)) || JSON.stringify(stable(saved.scientific_quality_review)) !== JSON.stringify(stable(intended))) throw new Error('The saved review could not be verified. Reload before relying on it.');
}
