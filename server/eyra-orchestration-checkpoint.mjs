import { validateOrchestrationPlan } from './eyra-orchestration-policy.mjs';
import { requestFingerprint, UUID } from './eyra-run-ledger.mjs';

const runStates = new Set(['running', 'completed', 'failed', 'partial', 'cancelled', 'needs_review']);
const actionStates = new Set(['started', 'succeeded', 'failed', 'needs_review']);
const validId = value => typeof value === 'string' && UUID.test(value) && value === value.toLowerCase();
const CALL_ID = 'orchestration_read_v1';

// Reconciliation is a trust boundary: only dense JSON-like receipts with
// explicit own data properties may contribute to an approval suggestion.
function ownData(value, key) {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return Boolean(descriptor?.enumerable && Object.hasOwn(descriptor, 'value'));
}
function plainRecord(value, fields) {
  return Boolean(value && typeof value === 'object'
    && [Object.prototype, null].includes(Object.getPrototypeOf(value))
    && fields.every(key => ownData(value, key)));
}
function denseReceipts(value, maximum) {
  if (!Array.isArray(value) || value.length > maximum || Reflect.ownKeys(value).length !== value.length + 1) return false;
  for (let i=0;i<value.length;i++) if (!ownData(value, String(i))) return false;
  return true;
}
const RUN_FIELDS = ['id','user_id','request_id','request_hash','status'];
const ACTION_FIELDS = ['id','run_id','user_id','call_id','tool_name','arguments_hash','status'];

/** A versioned contract for future explicitly approved, single read-only tool runs.
 * The host must persist the plan hash independently before any dispatch.
 * A hash is an integrity identifier, not authentication or approval.
 */
export function prepareOrchestrationCheckpoint(ownerId, input) {
  const plan = validateOrchestrationPlan(ownerId, input);
  const planHash = requestFingerprint({ kind: 'eyra-orchestration-v1', ...plan });
  const steps = plan.steps.map(step => ({
    ...step,
    callId: CALL_ID,
    argumentsHash: requestFingerprint({}),
    requestHash: requestFingerprint({ kind: 'eyra-orchestration-read-v1', planHash, ownerId: plan.ownerId, planId: plan.planId, stepId: step.stepId, requestId: step.requestId, tool: step.tool, args: {} }),
  }));
  // Static dependency waves are advisory, not execution or approval receipts.
  // Compute from the validated DAG without changing its persisted fingerprint.
  const dependencyWaves = [];
  const placed = new Set();
  while (placed.size < steps.length) {
    const wave = steps.filter(step => !placed.has(step.stepId)
      && step.dependsOn.every(id => placed.has(id))).map(step => step.stepId);
    if (!wave.length) throw new Error('CYCLIC_PLAN');
    dependencyWaves.push(wave);
    for (const id of wave) placed.add(id);
  }
  return { ownerId: plan.ownerId, planId: plan.planId, planHash, steps, dependencyWaves };
}

/** Interpret actual run/action ledger columns, not fabricated receipt versions.
 * Requires a complete, consistent, owner-scoped snapshot obtained by a trusted host.
 * Never dispatches, replays, writes or certifies external operation outcomes.
 */
export function reconcileOrchestrationCheckpoint(ownerId, input, expectedPlanHash, snapshot) {
  const plan = prepareOrchestrationCheckpoint(ownerId, input);
  if (expectedPlanHash !== plan.planHash) throw new Error('PLAN_HASH_MISMATCH');
  if (!plainRecord(snapshot, ['runs','actions'])) throw new Error('INVALID_LEDGER_SNAPSHOT');
  const { runs, actions } = snapshot;
  if (!denseReceipts(runs, plan.steps.length) || !denseReceipts(actions, plan.steps.length)) throw new Error('INVALID_LEDGER_SNAPSHOT');
  const expected = new Map(plan.steps.map(step => [step.requestId, step]));
  const runsByRequest = new Map(), runsById = new Map(), actionByRun = new Map(), actionIds = new Set();
  for (const row of runs) {
    if (!plainRecord(row, RUN_FIELDS)) throw new Error('INVALID_RUN_RECEIPT');
    const step = expected.get(row.request_id);
    if (!step || row.user_id !== plan.ownerId || !validId(row.id) || !runStates.has(row.status)
      || row.request_hash !== step.requestHash || runsByRequest.has(row.request_id) || runsById.has(row.id)) throw new Error('INVALID_RUN_RECEIPT');
    runsByRequest.set(row.request_id, row);
    runsById.set(row.id, step);
  }
  for (const row of actions) {
    if (!plainRecord(row, ACTION_FIELDS)) throw new Error('INVALID_ACTION_RECEIPT');
    const step = runsById.get(row.run_id);
    if (!step || row.user_id !== plan.ownerId || !validId(row.id) || actionIds.has(row.id) || actionByRun.has(row.run_id)
      || !actionStates.has(row.status) || row.call_id !== step.callId || row.tool_name !== step.tool
      || row.arguments_hash !== step.argumentsHash) throw new Error('INVALID_ACTION_RECEIPT');
    actionIds.add(row.id);
    actionByRun.set(row.run_id, row);
  }
  const states = new Map(plan.steps.map(step => {
    const run = runsByRequest.get(step.requestId);
    const action = run && actionByRun.get(run.id);
    let state = 'not_started';
    if (run) {
      if (run.status === 'completed' && action?.status === 'succeeded') state = 'completed';
      else if (run.status === 'running' && (!action || ['started', 'succeeded'].includes(action.status))) state = 'running';
      else state = 'needs_review';
    }
    return [step.stepId, state];
  }));
  // Even an otherwise valid receipt is inconsistent if prerequisites never completed.
  for (const step of plan.steps) {
    if (states.get(step.stepId) !== 'not_started' && step.dependsOn.some(id => states.get(id) !== 'completed')) throw new Error('DEPENDENCY_STATE_CONFLICT');
  }
  const pick = state => plan.steps.filter(step => states.get(step.stepId) === state).map(step => step.stepId);
  const completed = pick('completed'), running = pick('running'), needsReview = pick('needs_review');
  const readyForApproval = needsReview.length ? [] : plan.steps.filter(step => states.get(step.stepId) === 'not_started' && step.dependsOn.every(id => states.get(id) === 'completed')).map(step => step.stepId);
  return { planId: plan.planId, planHash: plan.planHash, status: needsReview.length ? 'needs_review' : completed.length === plan.steps.length ? 'completed' : 'pending', completed, running, needsReview, readyForApproval };
}
