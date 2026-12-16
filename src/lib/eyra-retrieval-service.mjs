import { shouldRetrieve, compactQuery } from './eyra-retrieval-plan.mjs';
import { collectEyraEvidence } from './eyra-evidence-fanout.mjs';

/**
 * Transport-neutral evidence fanout. Every provider is optional, but a chosen
 * retrieval always exposes partial failures. Source claims are never invented.
 */
export async function retrieveEyraEvidence(content, mode, workspaceContext, signal, adapters) {
  signal?.throwIfAborted();
  const intent = shouldRetrieve(content, mode);
  const query = compactQuery(content, workspaceContext);
  return collectEyraEvidence(intent, query, signal, adapters);
}
