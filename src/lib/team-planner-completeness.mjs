/** @param {unknown} value */
function filled(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Structural coverage of five role fields, not team quality, market fit or hiring readiness.
 * @param {unknown} roles
 */
export function measureTeamRoleCompleteness(roles) {
  if (!Array.isArray(roles) || roles.length === 0) return 0;
  let completed = 0;
  for (const role of roles) {
    if (!role || typeof role !== 'object' || Array.isArray(role)) continue;
    completed += Number(filled(role.role)) + Number(filled(role.why_needed))
      + Number(filled(role.ideal_background)) + Number(filled(role.where_to_find))
      + Number(Array.isArray(role.key_skills) && role.key_skills.some(filled));
  }
  return Math.round(completed / (roles.length * 5) * 100);
}

/** Remove ungrounded model estimates, retaining existing draft fields.
 * @param {Record<string, any>} result
 */
export function normalizeTeamPlanningDraft(result) {
  const draft = { ...result };
  delete draft.team_health_score;
  const roles = Array.isArray(draft.dream_team) ? draft.dream_team : [];
  draft.dream_team = roles.filter(role => role && typeof role === 'object' && !Array.isArray(role))
    .map(role => {
      const clean = { ...role };
      delete clean.equity_range;
      return clean;
    });
  draft.role_field_completeness = measureTeamRoleCompleteness(roles);
  return draft;
}
