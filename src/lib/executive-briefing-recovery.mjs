import { normalizeStoredExecutiveBriefing } from './executive-briefing.mjs';

// A failed Notes read is not an empty Notes collection. Recover the private
// session copy, but do not authorize a duplicate write on uncertain evidence.
export function recoverExecutiveBriefing({ cached, notes, ownerId }) {
  let local = null;
  let remote = null;
  let uncertain = !Array.isArray(notes) || notes.length > 1;
  if (ownerId && cached?.ownerId === ownerId && typeof cached.savedAt === 'string'
      && Number.isFinite(Date.parse(cached.savedAt)) && cached.analysis
      && typeof cached.analysis === 'object' && !Array.isArray(cached.analysis)) {
    try {
      local = normalizeStoredExecutiveBriefing({ ...cached.analysis, generated_at: cached.savedAt });
    } catch { /* Invalid cache is not a usable report. */ }
  }
  if (!uncertain && notes.length === 1) {
    const note = notes[0];
    try {
      if (!ownerId || note?.user_id !== ownerId || note.kind !== 'executive_briefing'
          || typeof note.briefing_payload?.generated_at !== 'string'
          || !note.briefing_payload.generated_at.trim()) throw new Error('Unverified note.');
      remote = normalizeStoredExecutiveBriefing(note.briefing_payload);
    } catch { uncertain = true; }
  }
  if (remote && (!local || Date.parse(remote.generated_at) >= Date.parse(local.generated_at))) {
    return { briefing: remote, noteState: 'saved', warning: '' };
  }
  return {
    briefing: local,
    noteState: uncertain ? 'uncertain' : 'unsaved',
    warning: uncertain
      ? 'Saved Notes could not be verified. Check your private Notes before creating another copy.'
      : '',
  };
}
