// Advisory bridge only. Never inserts jobs, grants approval or dispatches.
// A trusted host must independently authenticate the owner, reserve requests
// atomically, and enforce plan dependencies at claim AND execution time.
import { prepareOrchestrationCheckpoint } from './eyra-orchestration-checkpoint.mjs';
import { createQueueIntent } from './eyra-queue-policy.mjs';

/** Convert an immutable reviewed-plan fingerprint into bounded queue drafts.
 * Drafts are not persisted jobs, permission to enqueue, or proof of nonexecution.
 * @param {string} ownerId
 * @param {any} input
 * @param {string} expectedPlanHash
 * @param {number} notBefore
 * @param {number} now
 */
export function prepareOrchestrationQueueDrafts(ownerId,input,expectedPlanHash,notBefore,now) {
  const manifest=prepareOrchestrationCheckpoint(ownerId,input);
  if(expectedPlanHash!==manifest.planHash)throw Error('PLAN_HASH_MISMATCH');
  const steps=new Map(manifest.steps.map(step=>[step.stepId,step]));
  const waves=manifest.dependencyWaves.map(wave=>wave.map(stepId=>{
    const step=steps.get(stepId);
    const intent=createQueueIntent(manifest.ownerId,{requestId:step.requestId,tool:step.tool,notBefore},now);
    return {stepId,dependsOn:[...step.dependsOn],requestHash:step.requestHash,intent};
  }));
  return {planId:manifest.planId,planHash:manifest.planHash,kind:'advisory_queue_drafts',waves,persisted:false,dispatchAllowed:false};
}
