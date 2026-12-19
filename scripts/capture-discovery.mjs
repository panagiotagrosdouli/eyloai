import { readFile, open, stat } from 'node:fs/promises';
import pathModule from 'node:path';
import { searchAllPapersWithStatus } from '../src/lib/eyra-api.js';

const [path, ...ids] = process.argv.slice(2);
if (!path || !ids.length || new Set(ids).size !== ids.length) {
  throw new Error('Specify a new snapshot file and distinct query IDs from the selected query bank.');
}
const target = new URL(process.env.EYLO_LIVE_BASE_URL);
if (target.href !== target.origin + '/' || !(target.protocol === 'https:' ||
    (target.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)))) {
  throw new Error('Expected an HTTPS origin or local HTTP server.');
}
const bankVersion = process.env.EYLO_DISCOVERY_BANK || 'v1';
if (!['v1', 'v2', 'anchors-v1'].includes(bankVersion)) throw new Error('EYLO_DISCOVERY_BANK must be v1, v2 or anchors-v1.');
const bank = JSON.parse(await readFile(new URL('../benchmarks/discovery/queries.' + bankVersion + '.json', import.meta.url), 'utf8'));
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
// Reserve the immutable destination before any provider request. A collision
// or invalid output path must not consume research quota.
let parent = pathModule.dirname(path);
while (parent !== pathModule.dirname(parent)) {
  try {
    const parentStat = await stat(parent);
    if (!parentStat.isDirectory()) {
      const error = new Error(`ENOTDIR: parent component is not a directory: ${parent}`);
      error.code = 'ENOTDIR';
      throw error;
    }
    break;
  } catch (error) {
    if (error.code === 'ENOENT') {
      parent = pathModule.dirname(parent);
      continue;
    }
    throw error;
  }
}
const output = await open(path, 'wx');
snapshot.requested_ids = ids;
let activeQueryId = null;
try {
  for (const item of selected) {
    activeQueryId = item.id;
    const start = performance.now();
    const { papers, source_status } = await searchAllPapersWithStatus(item.query, { ...settings, level: item.level });
    snapshot.queries.push({
      ...item, latency_ms: Math.round(performance.now() - start), source_status,
      results: papers.slice(0, settings.limit).map(({ id, doi, title, year, url, source_index, indexed_by, authors, type, metadata_conflict, possible_publication_version }) =>
        ({ id, doi, title, year, url, source_index, indexed_by, authors, type, metadata_conflict, possible_publication_version: possible_publication_version === true })),
    });
    // Stop on a gateway outage or quota refusal. Preserve the failed query for diagnosis.
    if (!source_status.some(source => source.status === 'available') ||
        source_status.some(source => source.error_status === 429 || source.error_code === 'DISCOVERY_RATE_LIMITED')) {
      process.exitCode = 1;
      console.error('Retrieval stopped at ' + item.id + '. Inspect source_status before retrying.');
      break;
    }
  }
} catch (error) {
  // Preserve earlier successful queries; never invent a result for the failed one.
  snapshot.capture_error = { query_id: activeQueryId, code: 'CAPTURE_FAILED' };
  throw error;
} finally {
  snapshot.completed_at = new Date().toISOString();
  try {
    await output.writeFile(JSON.stringify(snapshot, null, 2) + '\n');
  } finally {
    await output.close();
  }
}
