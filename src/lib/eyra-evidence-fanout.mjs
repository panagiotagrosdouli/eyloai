import { peopleOfPapers } from './paper-people.mjs';
import { readFundingSourceBundle } from './funding-source-contract.mjs';

// A failed or malformed provider is not a successful empty search.
function records(value) {
  if (!Array.isArray(value)) throw new Error('Invalid evidence provider response.');
  for (const row of value) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Invalid evidence provider record.');
  }
  return value;
}

/** Validate scholarly coverage before exposing retrieved records as evidence.
 * Adapters without coverage metadata remain supported only when explicitly optional.
 */
export function readScholarlyEvidenceBundle(result, requireStatus = false) {
  const items = records(result?.papers);
  const status = result?.source_status;
  if (status == null && !requireStatus) return { items, status: [] };
  if (!Array.isArray(status) || !status.length) throw new Error('Invalid evidence source status.');
  const seen = new Set();
  for (const row of status) {
    if (!row || typeof row !== 'object' || Array.isArray(row)
      || typeof row.id !== 'string' || !row.id.trim() || row.id !== row.id.trim()
      || seen.has(row.id) || !['available', 'unavailable'].includes(row.status)) {
      throw new Error('Invalid evidence source status.');
    }
    seen.add(row.id);
  }
  if (!status.some(row => row.status === 'available')) throw new Error('No scholarly index answered successfully.');
  return { items, status };
}

/** Collect independent provider outcomes, including synchronous adapter failures. */
export async function collectEyraEvidence(intent, query, signal, adapters) {
  signal?.throwIfAborted();
  const tasks = [];
  const add = (kind, retrieve) => {
    // Defer invocation until a promise exists so an immediate throw is isolated.
    tasks.push(Promise.resolve().then(() => {
      signal?.throwIfAborted();
      return retrieve();
    }).then(result => ({ kind, ...result })));
  };
  if (intent.papers) {
    add('papers', async () => {
      const result = await adapters.searchPapers(query, { limit: 16, signal });
      return readScholarlyEvidenceBundle(result);
    });
  }
  if (intent.people) {
    add('researchers', async () => ({ items: records(await adapters.searchAuthors(query, 6, { throwOnError: true, signal })) }));
    add('institutions', async () => ({ items: records(await adapters.searchInstitutions(query, 4, { throwOnError: true, signal })) }));
  }
  if (intent.funding) {
    add('funding', async () => readFundingSourceBundle(await adapters.searchFunding(query, 10, { signal })));
  }
  if (!tasks.length) return { query, blocks: [], sources: [], attempted: false };
  const settled = await Promise.allSettled(tasks);
  signal?.throwIfAborted();
  const groups = Object.fromEntries(settled.filter(result => result.status === 'fulfilled').map(result => [result.value.kind, result.value]));
  const failedCount = settled.filter(result => result.status === 'rejected').length;
  // A question about a topic also shows who works on it, from the same papers.
  if (groups.papers && !groups.researchers) groups.researchers = { kind: 'researchers', items: peopleOfPapers(groups.papers.items, 4) };
  const packet = adapters.buildEvidence(groups, failedCount);
  return { query, ...packet, attempted: true };
}
