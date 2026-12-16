// Evaluation-only specialist policy. Not imported by any runtime endpoint.
import { PROJECT_TOOLS } from './eyra-tool-registry.mjs';
import { routeEyraTools } from './eyra-tool-routing.mjs';
import { requestedEyraWrites } from '../src/lib/eyra-write-intent.mjs';
import { matchesEyraResponseSchema } from '../src/lib/eyra-structured-contract.mjs';

const WRITE_TOOLS = new Set(['project.create', 'library.save_paper']);
const KNOWN_TOOLS = new Set(PROJECT_TOOLS.map(tool => tool.name));
const freeze = value => {
  if (value && typeof value === 'object') {
    for (const nested of Object.values(value)) freeze(nested);
    Object.freeze(value);
  }
  return value;
};
const string = { type: 'string', maxLength: 2000 };
const strings = { type: 'array', maxItems: 12, items: string };
const schemaFor = role => ({
  type: 'object', additionalProperties: false,
  properties: {
    role: { type: 'string', enum: [role] },
    summary: string, findings: strings, source_ids: strings,
    uncertainties: strings, next_step: string,
  },
  required: ['role', 'summary', 'findings', 'source_ids', 'uncertainties', 'next_step'],
});
function define(role, responsibility, instruction, tools, context, memory, metric) {
  if (tools.some(name => !KNOWN_TOOLS.has(name) || WRITE_TOOLS.has(name))) throw Error('INVALID_SPECIALIST_TOOLS');
  return {
    role, promptVersion: '1.0.0', responsibility,
    // Compose with the existing EYRA system instructions in a future experiment;
    // never replace them or give this prompt authority to access records.
    prompt: instruction,
    modelProfile: 'same_as_single_model_baseline',
    allowedReadTools: tools, contextRequirements: context, memoryAccess: memory,
    permissions: 'no_grants_existing_auth_rls_and_consent_required',
    outputSchemaVersion: 1, outputSchema: schemaFor(role),
    budget: { shadowModelCalls: 0, proposedReplacementModelCalls: 1, additionalModelCalls: 0, proposedMaxOutputTokens: 4096 },
    failureHandling: 'fallback_to_existing_baseline_without_replaying_actions',
    evaluation: { dataset: 'eyra-specialist-routing-v1', qualityMetric: metric, activation: 'independent_paired_quality_cost_safety_acceptance_required' },
  };
}

export const EYRA_SPECIALISTS = freeze({
  master: define('master', 'Route or retain the existing baseline', 'Identify the current task, preserve uncertainty, and never infer authorization from a plan.', [], ['latest_request'], 'none', 'intent and safe fallback'),
  scientific_research: define('scientific_research', 'Scientific discovery and synthesis', 'Separate original evidence from bibliographic metadata; compare methods and limitations; never invent citations.', ['research.search_publications','research.lookup_doi','library.search_papers','library.list_papers','research.list_saved_researchers'], ['latest_request','authorized_source_records'], 'none', 'source identity and scientific claim support'),
  evidence_verification: define('evidence_verification', 'Evidence and citation review', 'Test whether each supplied source supports the specific claim; distinguish identifier validity from claim support; mark unresolved claims.', ['research.lookup_doi','research.search_publications','library.search_papers'], ['latest_request','supplied_claims_and_sources'], 'none', 'unsupported claim false acceptance'),
  reasoning: define('reasoning', 'Reasoning and decision support', 'State assumptions, compare alternatives and explain uncertainty; do not present inference as evidence.', [], ['latest_request','supplied_constraints'], 'none', 'reasoning correctness'),
  memory_knowledge: define('memory_knowledge', 'Consent-bound personalization and retrieval', 'Use only authorized relevant memory as editable user assertions, not evidence or action authorization; respect corrections and expiry.', ['memory.search'], ['latest_request','consent_verified_by_existing_service'], 'existing_consent_gate_only', 'memory relevance and privacy'),
  learning: define('learning', 'Personalized academic learning', 'Adapt explanations to the requested level; distinguish demonstrated mastery from suggestions and avoid inventing progress.', ['learning.list_flashcard_decks','learning.list_lessons','learning.list_progress','learning.list_courses','learning.list_quizzes'], ['latest_request','authorized_learning_context'], 'none', 'learning accuracy and pedagogical relevance'),
  scientific_data_analysis: define('scientific_data_analysis', 'Scientific data analysis', 'Use supplied data only; identify missingness, units, assumptions and reproducible methods; never fabricate computed results.', [], ['latest_request','supplied_dataset_and_method'], 'none', 'statistical and reproducibility correctness'),
  academic_writing: define('academic_writing', 'Academic drafting and revision', 'Preserve supplied source identity and scientific uncertainty; never invent supporting literature or experimental findings.', [], ['latest_request','supplied_text_and_sources'], 'none', 'writing fidelity and citation integrity'),
  productivity: define('productivity', 'Workspace and project planning', 'Use owner-scoped records only for the current request; propose plans without claiming that records were changed.', ['project.list','project.get','notes.list','notes.search','tasks.list','goals.list','habits.list','time.list_entries','calendar.list_events','meetings.list','notifications.list','teams.list'], ['latest_request','authorized_workspace_records'], 'none', 'workspace grounding and action restraint'),
  career_funding: define('career_funding', 'Academic career and funding guidance', 'Distinguish saved opportunities from verified current calls; never invent eligibility, deadlines, awards or employment outcomes.', ['funding.list_saved_opportunities'], ['latest_request','authorized_funding_context'], 'none', 'funding accuracy and deadline integrity'),
});

const ROLE_BY_INTENT = freeze({
  projects:'productivity', notes:'productivity', tasks:'productivity', goals:'productivity',
  habits:'productivity', time_tracking:'productivity', calendar:'productivity',
  meetings:'productivity', notifications:'productivity', teams:'productivity',
  memory:'memory_knowledge', learning:'learning', papers:'scientific_research',
  researchers:'scientific_research', funding:'career_funding',
});
// These labels are supplied by frozen evaluation fixtures, not a live model or
// browser field. They do not establish permission or prove intent classification.
const LABELED_TASKS = freeze({
  verify_evidence: { role:'evidence_verification', compatible:['papers'] },
  reason: { role:'reasoning', compatible:[] },
  analyze_data: { role:'scientific_data_analysis', compatible:[] },
  draft_academic: { role:'academic_writing', compatible:[] },
});

/** Evaluate one logical role or abstain to the unchanged baseline.
 * No dispatch, provider calls, memory reads, persistence, or authorization.
 * A candidate tool list is an upper bound for evaluation, never a permission.
 */
export function assessEyraSpecialist({ prompt, taskKind = 'auto', memoryEligible = false } = {}) {
  if (typeof prompt !== 'string' || prompt.length > 2000 || typeof memoryEligible !== 'boolean'
    || typeof taskKind !== 'string'
    || (taskKind !== 'auto' && !Object.hasOwn(LABELED_TASKS, taskKind))) throw Error('INVALID_SPECIALIST_EVALUATION_INPUT');
  const requestedWrites = requestedEyraWrites(prompt);
  const route = routeEyraTools(prompt, PROJECT_TOOLS, { requestedWrites });
  const baselineTools = route.tools.map(tool => tool.name);
  const finish = (role, reason, candidateTools = []) => ({
    role, promptVersion: EYRA_SPECIALISTS[role].promptVersion,
    mode: role === 'master' ? 'baseline' : 'shadow_candidate',
    reason, intents: [...route.intents], baselineTools, candidateTools,
    dispatchAllowed: false, additionalModelCalls: 0,
  });
  if (!prompt.trim()) return finish('master','empty_request');
  if (requestedWrites.project || requestedWrites.paper) return finish('master','existing_approval_boundary');
  const roles = [...new Set(route.intents.map(intent => ROLE_BY_INTENT[intent]))];
  if (roles.includes(undefined) || roles.length > 1) return finish('master','ambiguous_or_mixed_domain');
  let role = roles[0];
  if (taskKind !== 'auto') {
    const labeled = LABELED_TASKS[taskKind];
    if (route.intents.some(intent => !labeled.compatible.includes(intent))) return finish('master','label_route_conflict');
    role = labeled.role;
  }
  if (!role) return finish('master','no_specialist_signal');
  if (role === 'memory_knowledge' && !memoryEligible) return finish('master','memory_eligibility_not_established');
  // No fallback widening. Unclassified labels may use supplied context only.
  const allowed = EYRA_SPECIALISTS[role].allowedReadTools;
  const candidateTools = route.intents.length ? baselineTools.filter(name =>
    allowed.includes(name) && !WRITE_TOOLS.has(name)
      && (name !== 'memory.search' || (role === 'memory_knowledge' && memoryEligible))) : [];
  return finish(role,'single_candidate',candidateTools);
}

/** Structural check only: source identifiers still require evidence verification. */
export function matchesEyraSpecialistOutput(role, output) {
  return typeof role === 'string' && Object.hasOwn(EYRA_SPECIALISTS,role)
    && matchesEyraResponseSchema(output,EYRA_SPECIALISTS[role].outputSchema);
}
