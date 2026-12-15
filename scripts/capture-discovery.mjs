import { readFile, writeFile } from 'node:fs/promises';
import { searchAllPapersWithStatus } from '../src/lib/eyra-api.js';

const [path, ...ids] = process.argv.slice(2);
if (!path || !ids.length || new Set(ids).size !== ids.length) {
  throw new Error('Specify a new snapshot file and distinct query IDs from queries.v1.json.');
}
const target = new URL(process.env.EYLO_LIVE_BASE_URL);
if (target.href !== target.origin + '/' || !(target.protocol === 'https:' ||
    (target.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)))) {
  throw new Error('Expected an HTTPS origin or local HTTP server.');
}
const bank = JSON.parse(await readFile(new URL('../benchmarks/discovery/queries.v1.json', import.meta.url), 'utf8'));
const selected = ids.map(id => {
  const item = bank.queries.find(entry => entry.id === id);
  if (!item) throw new Error('Unknown query ID: ' + id);
  return item;
});
const settings = { goal: 'review', recency: 'balanced', limit: 10, proxyBaseUrl: target.origin, includeSourceLatency: true };
const snapshot = {
  bank_version: bank.version, started_at: new Date().toISOString(), settings,
  human_judged: false, queries: [],
};
for (const item of selected) {
  const start = performance.now();
  const { papers, source_status } = await searchAllPapersWithStatus(item.query, { ...settings, level: item.level });
  snapshot.queries.push({
    ...item, latency_ms: Math.round(performance.now() - start), source_status,
    results: papers.slice(0, settings.limit).map(({ id, doi, title, year, url, source_index, indexed_by, possible_publication_version }) =>
      ({ id, doi, title, year, url, source_index, indexed_by, possible_publication_version })),
  });
  // Stop on a gateway outage or quota refusal. Preserve the failed query for diagnosis.
  if (!source_status.some(source => source.status === 'available') ||
      source_status.some(source => source.error_status === 429 || source.error_code === 'DISCOVERY_RATE_LIMITED')) {
    process.exitCode = 1;
    console.error('Retrieval stopped at ' + item.id + '. Inspect source_status before retrying.');
    break;
  }
}
snapshot.requested_ids = ids;
snapshot.completed_at = new Date().toISOString();
await writeFile(path, JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' });
