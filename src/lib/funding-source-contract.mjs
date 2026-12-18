// Shared funding response contract for the official-provider API and consumers.
export function readFundingSourceBundle(result) {
  if (!result || typeof result !== 'object' || Array.isArray(result)
    || !Array.isArray(result.items) || typeof result.partial_results !== 'boolean'
    || typeof result.source !== 'string' || !result.source.trim()
    || result.source !== result.source.trim()) throw new Error('Funding source coverage was not confirmed.');
  for (const row of result.items) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Funding source coverage was not confirmed.');
  }
  return { items: result.items, partial_results: result.partial_results };
}
