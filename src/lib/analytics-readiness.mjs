/**
 * Deployment operator-controlled capability. The flag is an explicit switch,
 * not scientific or security certification. Set it ONLY after staging and
 * production acceptance of the real get_workspace_analytics database RPC.
 */
export function analyticsEnabled(env = process.env) {
  return env.EYLO_ANALYTICS_ENABLED === '1';
}

export const ANALYTICS_COUNT_LABELS = Object.freeze({
  projects: 'Projects', saved_papers: 'Saved papers', saved_researchers: 'Researchers',
  saved_opportunities: 'Opportunities', meetings: 'Meetings', watchlists: 'Watchlists',
});

const count = value => Number.isSafeInteger(value) && value >= 0;
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

export function validWorkspaceAnalyticsPayload(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (!['personal', 'institution'].includes(value.scope)) return false;
  if (!text(value.institution_id, 200) || !text(value.institution_name, 500)) return false;
  if (!count(value.members) || value.members < 1 || (value.scope === 'personal' && value.members !== 1)) return false;
  if (!text(value.generated_at, 100) || !/^\d{4}-\d{2}-\d{2}T/.test(value.generated_at) || !Number.isFinite(Date.parse(value.generated_at))) return false;
  if (!count(value.ai_actions_this_month)) return false;
  const counts = value.counts;
  if (!counts || typeof counts !== 'object' || Array.isArray(counts)) return false;
  return Object.keys(ANALYTICS_COUNT_LABELS).every(key => Object.hasOwn(counts, key) && count(counts[key]));
}

// Return only the documented aggregate fields, not arbitrary RPC metadata.
export function projectWorkspaceAnalytics(value) {
  if (!validWorkspaceAnalyticsPayload(value)) throw new Error('Workspace analytics returned an invalid response.');
  return {
    scope: value.scope, institution_id: value.institution_id, institution_name: value.institution_name,
    members: value.members, ai_actions_this_month: value.ai_actions_this_month, generated_at: value.generated_at,
    counts: Object.fromEntries(Object.keys(ANALYTICS_COUNT_LABELS).map(key => [key, value.counts[key]])),
  };
}

export function describeAnalyticsScope(scope) {
  return scope === 'institution'
    ? 'Aggregates across the personal workspaces of active members in the selected institution. Not an organization-owned project inventory or a measure of research quality.'
    : 'Your personal workspace only. Organization-wide analytics require an authorized institutional role.';
}
