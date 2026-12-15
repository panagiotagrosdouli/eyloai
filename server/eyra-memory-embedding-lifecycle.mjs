import { createHash } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const categories = new Set(['preference', 'interest', 'goal', 'project_context', 'other']);
const idValid = value => typeof value === 'string' && UUID.test(value);
const modelValid = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 128;

/** Digest the exact, versioned provider input; any content/category edit invalidates it. */
export function memoryEmbeddingInput(memory) {
  if (!categories.has(memory?.category) || memory.provenance !== 'user_asserted'
    || typeof memory.content !== 'string' || !memory.content.trim() || Array.from(memory.content).length > 2000) {
    throw new Error('Invalid memory embedding input.');
  }
  const text = JSON.stringify(['eyra-memory-v1', memory.category, memory.content]);
  return { text, revision: createHash('sha256').update(text, 'utf8').digest('hex') };
}

function eligible(snapshot, ownerId, memoryId, now) {
  const consent = snapshot?.consent;
  if (!consent || consent.user_id !== ownerId || typeof consent.memory_enabled !== 'boolean'
    || typeof consent.semantic_enabled !== 'boolean') throw new Error('Unverified memory consent.');
  if (!consent.memory_enabled || !consent.semantic_enabled) return null;
  // The persistence adapter must provide a server-controlled, non-reused consent epoch.
  if (!idValid(consent.epoch)) throw new Error('Unverified memory consent epoch.');
  const memory = snapshot.memory;
  if (memory === null) return null;
  if (memory?.id !== memoryId || memory.user_id !== ownerId) throw new Error('Unverified memory owner.');
  const expires = typeof memory.expires_at === 'string' ? Date.parse(memory.expires_at) : NaN;
  if (!Number.isFinite(expires) || !Number.isFinite(now)) throw new Error('Invalid memory expiration.');
  if (expires <= now) return null;
  return { ...memoryEmbeddingInput(memory), epoch: consent.epoch };
}

/**
 * One explicitly requested, bounded embedding attempt. No queue, retries or implicit opt-in.
 * readSnapshot must authenticate the caller, not trust ownerId from a request body.
 * persistIfCurrent MUST atomically recheck owner, live consent epoch, content revision
 * and expiry in the store transaction. The second read is defense in depth, not a lock.
 * Revocation cannot retract text already sent to a provider during an in-flight call.
 */
export async function embedMemoryIfCurrent({ ownerId, memoryId, model, dimensions, enabled = false, signal, now = Date.now }, adapters) {
  if (!idValid(ownerId) || !idValid(memoryId) || typeof enabled !== 'boolean'
    || !modelValid(model) || !Number.isInteger(dimensions) || dimensions < 2 || dimensions > 3072
    || typeof now !== 'function') throw new Error('Invalid memory embedding policy.');
  signal?.throwIfAborted();
  if (!enabled) return { status: 'disabled' };
  const scope = { ownerId, memoryId, signal };
  const before = eligible(await adapters.readSnapshot(scope), ownerId, memoryId, now());
  signal?.throwIfAborted();
  if (!before) return { status: 'ineligible' };
  const result = await adapters.embed({ text: before.text, model, signal });
  signal?.throwIfAborted();
  if (result?.model !== model || !Array.isArray(result.vector) || result.vector.length !== dimensions
    || !Array.from(result.vector).every(Number.isFinite) || !result.vector.some(x => x !== 0)) {
    throw new Error('Invalid memory embedding response.');
  }
  const vector = [...result.vector];
  const after = eligible(await adapters.readSnapshot(scope), ownerId, memoryId, now());
  signal?.throwIfAborted();
  if (!after || after.revision !== before.revision || after.epoch !== before.epoch) return { status: 'superseded' };
  const receipt = await adapters.persistIfCurrent({ ...scope, consentEpoch: before.epoch, revision: before.revision, model, vector });
  if (receipt === null) return { status: 'superseded' };
  if (receipt?.ownerId !== ownerId || receipt.memoryId !== memoryId || receipt.consentEpoch !== before.epoch
    || receipt.revision !== before.revision || receipt.model !== model || receipt.dimensions !== dimensions) {
    throw new Error('Unverified memory embedding receipt.');
  }
  return { status: 'stored', memoryId, consentEpoch: before.epoch, revision: before.revision, model };
}
