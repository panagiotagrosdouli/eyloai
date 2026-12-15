// Tool events are untrusted server/provider envelopes. A missing or unfamiliar
// status must never be presented as a completed workspace mutation.
export function formatUnverifiedEyraToolAction(action) {
  // A failed write has no receipt by definition; preserve its known failure
  // status instead of presenting it as potentially still pending.
  if (action?.status === 'failed' || action?.status === 'needs_review') return formatEyraToolFailure(action);
  const knownTool = typeof action?.tool === 'string'
    && /^[a-z][a-z0-9_.-]{0,79}$/i.test(action.tool)
    ? action.tool : 'Workspace action';
  if (action?.status === 'succeeded') {
    return `- ${knownTool} reported success, but the result details could not be verified here. Check the actual workspace record.`;
  }
  return `- ${knownTool}: **Outcome not confirmed.** Review the agent run and the workspace record before retrying; the action may still be pending.`;
}

export function hasEyraWriteReceipt(action) {
  if (action?.status !== 'succeeded' || !['project.create', 'library.save_paper'].includes(action.tool)) return false;
  // Writes are confirmed by the owner-scoped executor only after it reads the
  // persisted row back. UUID shape alone is not a write receipt.
  if (action.result?.verified !== true) return false;
  const id = action.result?.id;
  return typeof id === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

export function formatEyraToolFailure(action) {
  // Failure metadata can originate from upstream providers. Never echo raw
  // error strings in the user-visible transcript: they can include private
  // record text, tokens, URLs or untrusted Markdown.
  const tool = typeof action?.tool === 'string'
    && /^[a-z][a-z0-9_.-]{0,79}$/i.test(action.tool)
    ? action.tool : 'Workspace action';
  if (action?.status === 'needs_review') {
    return `- **Outcome uncertain — manual review required:** ${tool}. Check the agent run and actual workspace record before retrying.`;
  }
  return `- ${tool} failed. Check the agent run and workspace record before retrying; the operation was not confirmed.`;
}

/** Show a privacy-preserving receipt when the model used consented memory. */
export function formatEyraMemoryReceipt(action) {
  if (action?.tool !== 'memory.search' || action.status !== 'succeeded') return null;
  const rows = action.result;
  const categories = new Set(['preference', 'interest', 'goal', 'project_context', 'other']);
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const valid = Array.isArray(rows) && rows.length <= 5 && Array.from(rows).every(row => (
    row !== null && typeof row === 'object' && !Array.isArray(row)
    && typeof row.id === 'string' && uuid.test(row.id) && categories.has(row.category)
    && row.provenance === 'user_asserted_not_verified_scientific_evidence'
    && typeof row.content === 'string' && row.content.length <= 2000
    && Number.isFinite(row.relevance) && typeof row.expires_at === 'string'
    && Number.isFinite(Date.parse(row.expires_at))
  )) && new Set(rows.map(row => row.id.toLowerCase())).size === rows.length;
  if (!valid) {
    return '- EYRA memory search reported success, but its result could not be verified. Review EYRA Memory before relying on retrieved context.';
  }
  const count = rows.length;
  const result = count === 0
    ? 'No saved memory entries matched.'
    : `Searched ${count} consented long-term memory ${count === 1 ? 'entry' : 'entries'}.`;
  return `- ${result} Saved entries are your assertions, not verified evidence. [Review, edit, or delete EYRA Memory](/tools/memory).`;
}
