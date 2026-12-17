// Memory only, scoped to a single public first-page search. Never cache failures.
// The gateway still owns shared quotas, upstream coordination and retry limits.
export function createDiscoverySourceSession(profile) {
  const key = JSON.stringify(profile);
  const completed = new Map();
  const gap = (String(profile.topic).match(/\b(?:AND|OR|NOT)\b/gi)?.length || 0) > 5 ? 1000 : 100;
  let queue = Promise.resolve();
  let nextStart = 0;

  async function run(id, load, signal) {
    signal.throwIfAborted();
    if (completed.has(id)) return completed.get(id);
    const execute = async () => {
      signal.throwIfAborted();
      // A prior queued request may have populated this source while we waited.
      if (completed.has(id)) return completed.get(id);
      if (id.startsWith('openalex')) {
        const delay = nextStart - Date.now();
        if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
        signal.throwIfAborted();
        nextStart = Date.now() + gap;
      }
      const result = await load();
      signal.throwIfAborted();
      completed.set(id, result);
      return result;
    };
    if (!id.startsWith('openalex')) return execute();
    const pending = queue.then(execute);
    queue = pending.then(() => undefined, () => undefined);
    return pending;
  }
  return { has: id => completed.has(id), matches: candidate => JSON.stringify(candidate) === key, run };
}

// Preserve the order and selection already being read, including later pages.
// Replace matching records with freshly merged provenance from the ranking pass.
export function retainDiscoveryPapers(current, ranked) {
  const key = paper => paper._dedupeKey || paper.id;
  const fresh = new Map(ranked.map(paper => [key(paper), paper]));
  const retained = current.map(paper => {
    const updated = fresh.get(key(paper));
    fresh.delete(key(paper));
    return updated || paper;
  });
  return [...retained, ...fresh.values()];
}
