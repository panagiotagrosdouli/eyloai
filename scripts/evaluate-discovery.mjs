import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { queryBootstrapIntervals } from './lib/discovery-bootstrap.mjs';
import { benchmarkCandidateRecords, canonicalRecordId, evaluateQuery, summarize } from './lib/discovery-metrics.mjs';

const [mode, resultsPath, judgmentsPath, outputPath] = process.argv.slice(2);
const usage = 'Usage: node scripts/evaluate-discovery.mjs template <retrieval.json> <labels.json> OR node scripts/evaluate-discovery.mjs evaluate <retrieval.json> <labels.json> [report.json]';
if (!['template', 'evaluate'].includes(mode) || !resultsPath || !judgmentsPath) throw new Error(usage);
const dataset = JSON.parse(await readFile(resolve(resultsPath), 'utf8'));
if (!Array.isArray(dataset.queries) || !dataset.queries.length) throw new Error('Retrieval must have {queries:[{id,domain,intent,results:[{id,doi,title,source_index}]}]}.');
const snapshot_sha256 = createHash('sha256').update(JSON.stringify(dataset)).digest('hex');
if (dataset.requested_ids && JSON.stringify(dataset.requested_ids) !== JSON.stringify(dataset.queries.map(q => q.id))) {
  throw new Error('Incomplete retrieval snapshot.');
}
const ids = new Set();
const expectedEvidence = new Map();
for (const query of dataset.queries) {
  if (typeof query.id !== 'string' || !query.id.trim() || ids.has(query.id) || !Array.isArray(query.results)) throw new Error('Every query needs a unique id and a results array.');
  ids.add(query.id);
  const records = benchmarkCandidateRecords(query.results, query.candidate_pool);
  expectedEvidence.set(query.id, new Map(records.map(record => [canonicalRecordId(record), {
    query: query.query || '', title: record.title || '', year: record.year ?? null, url: record.url || '',
  }])));
}
const poolModes = new Set(dataset.queries.map(q => q.candidate_pool === undefined ? 'retrieved-top-k' : 'explicit-comparative'));
if (poolModes.size > 1) throw new Error('Do not aggregate mixed judgment-pool protocols in one benchmark.');
if (mode === 'template') {
  const template = {
    snapshot_sha256,
    warning: 'Unjudged template. Assign independent relevance grades before calculating metrics.',
    rubric: { 0: 'Not relevant', 1: 'Partially relevant', 2: 'Directly relevant' },
    judgments: dataset.queries.flatMap(query => benchmarkCandidateRecords(query.results, query.candidate_pool).map(record => ({
      query_id: query.id, query: query.query || '', url: record.url || '', year: record.year ?? null,
      record_id: canonicalRecordId(record),
      title: record.title || '',
      grade: null,
      annotator: '',
      note: '',
    }))),
  };
  await mkdir(dirname(resolve(judgmentsPath)), { recursive: true });
  await writeFile(resolve(judgmentsPath), JSON.stringify(template, null, 2) + '\n', { flag: 'wx' });
  console.log(`Created unjudged annotation template: ${judgmentsPath}. No quality metric calculated.`);
} else {
  const payload = JSON.parse(await readFile(resolve(judgmentsPath), 'utf8'));
  if (!Array.isArray(payload.judgments)) throw new Error('Labels require a judgments array.');
  if (payload.snapshot_sha256 !== snapshot_sha256) throw new Error('Snapshot mismatch. Regenerate the template and verify judgments.');
  const judgmentsByQuery = new Map();
  for (const label of payload.judgments) {
    if (!ids.has(label.query_id)) throw new Error(`Unknown query ID: ${label.query_id}`);
    if (typeof label.annotator !== 'string' || !label.annotator.trim()) throw new Error(`Missing annotator for ${label.query_id}/${label.record_id}`);
    const frozen = expectedEvidence.get(label.query_id)?.get(label.record_id);
    if (!frozen) throw new Error(`Judgment outside frozen candidate pool: ${label.query_id}/${label.record_id}`);
    for (const field of ['query', 'title', 'year', 'url']) {
      if (label[field] !== frozen[field]) throw new Error(`Altered judgment evidence metadata: ${label.query_id}/${label.record_id}/${field}`);
    }
    if (typeof label.note !== 'string' || !label.note.trim()) throw new Error(`Missing judgment justification: ${label.query_id}/${label.record_id}`);
    const labels = judgmentsByQuery.get(label.query_id) || [];
    labels.push(label);
    judgmentsByQuery.set(label.query_id, labels);
  }
  const rows = dataset.queries.map(query => ({
    id: query.id, domain: query.domain, intent: query.intent,
    ...evaluateQuery({ latency_ms: query.latency_ms, source_status: query.source_status, results: query.results, candidate_pool: query.candidate_pool, judgments: judgmentsByQuery.get(query.id) || [] }),
  }));
  const byDomain = Object.fromEntries([...new Set(rows.map(row => row.domain))].map(domain =>
    [domain, summarize(rows.filter(row => row.domain === domain))]));
  const byIntent = Object.fromEntries([...new Set(rows.map(row => row.intent))].map(intent =>
    [intent, summarize(rows.filter(row => row.intent === intent))]));
  const report = {
    snapshot_sha256,
    generated_at: new Date().toISOString(),
    methodology: 'Complete judgments of explicitly frozen candidates; relevance 0,1,2; P@5 grade>=2; nDCG@10 gains=2^grade-1.',
    judgment_pool: [...poolModes][0],
    caution: 'Metrics refer to this labeled pool and retrieval snapshot, not general scientific validity.',
    overall: summarize(rows), by_domain: byDomain, by_intent: byIntent, per_query: rows,
    uncertainty: queryBootstrapIntervals(rows),
  };
  if (outputPath) {
    await mkdir(dirname(resolve(outputPath)), { recursive: true });
    await writeFile(resolve(outputPath), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  }
  console.log(JSON.stringify({ overall: report.overall, by_domain: byDomain, by_intent: byIntent, judgment_pool: report.judgment_pool, uncertainty: report.uncertainty }, null, 2));
}
