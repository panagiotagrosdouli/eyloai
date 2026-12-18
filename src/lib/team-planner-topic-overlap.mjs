const STOP = new Set(['and','for','from','with','the','research','researcher','scientist','senior','junior','team','role','project','skills','lead','expert','experience','και','για','των','στην']);

 /** @param {unknown[]} values */
function tokens(values) {
  return new Set(values.filter(value => typeof value === 'string').flatMap(value =>
    String(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []
  ).filter(term => !STOP.has(term)));
}

/** Literal overlap with structured OpenAlex publication topics, not a competence or availability score.
 * @param {unknown} candidates
 * @param {unknown} roles
 */
export function annotateTeamCandidates(candidates, roles) {
  const roleTerms = (Array.isArray(roles) ? roles : []).flatMap(role => {
    if (typeof role?.role !== 'string' || !role.role.trim()) return [];
    return [{ role: role.role, terms: tokens([role.role, ...(Array.isArray(role.key_skills) ? role.key_skills : [])]) }];
  }).filter(role => role.terms.size > 0);
  return (Array.isArray(candidates) ? candidates : []).map(researcher => {
    const topics = (Array.isArray(researcher?.openalex_topics) ? researcher.openalex_topics : [])
      .filter(topic => typeof topic?.id === 'string' && /^https:\/\/openalex\.org\/T\d+$/i.test(topic.id) && typeof topic.name === 'string' && topic.name.trim());
    const roleMatches = roleTerms.flatMap(({ role, terms }) => {
      const matchedTopics = topics.filter(topic => [...tokens([topic.name])].some(term => terms.has(term)));
      return matchedTopics.length ? [{ role, topics: [...new Set(matchedTopics.map(topic => topic.name))] }] : [];
    });
    return { ...researcher, topic_overlap: { status: !topics.length ? 'unavailable' : !roleTerms.length ? 'role_terms_unavailable' : roleMatches.length ? 'overlap' : 'no_overlap', roleMatches } };
  });
}
