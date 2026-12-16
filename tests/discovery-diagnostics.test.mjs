import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { canonicalRecordId, evaluateQuery } from '../scripts/lib/discovery-metrics.mjs';
import { diagnoseDiscoveryQuery, summarizeKnownItems } from '../scripts/lib/discovery-diagnostics.mjs';

test('historical COM-01 exposes partial coverage and repeated title without inferring relevance', async () => {
  const snapshot = JSON.parse(await readFile(new URL('../benchmarks/discovery/2026-12-14/COM-01.json', import.meta.url), 'utf8'));
  const d = diagnoseDiscoveryQuery(snapshot.queries[0]);
  assert.equal(d.returned_top10, 10);
  assert.equal(d.exact_identity_duplicates, 0);
  assert.equal(d.same_title_distinct_identity_groups, 1);
  assert.equal(d.possible_version_flagged_records, null);
  assert.equal(d.provider_availability, 0.8);
  assert.deepEqual(d.rate_limited_providers, ['semantic_scholar']);
  assert.equal(d.latency_ms, 11570);
  assert.equal('precision_at_5' in d, false);
});

test('recorded false differs from missing flags and exact identity is not a version relationship', () => {
  const row = { id: 'fixture', title: 'A sufficiently long synthetic title for this test', possible_publication_version: false };
  assert.equal(diagnoseDiscoveryQuery({ results: [row, row] }).exact_identity_duplicates, 1);
  assert.equal(diagnoseDiscoveryQuery({ results: [row] }).possible_version_flagged_records, 0);
  assert.equal(diagnoseDiscoveryQuery({ results: [row, { id: 'other' }] }).possible_version_flagged_records, null);
  assert.equal(diagnoseDiscoveryQuery({ results: [] }).provider_availability, null);
});

test('total provider outage remains a diagnostic, invalid statuses fail closed', () => {
  const sources = ['openalex', 'arxiv', 'europe_pmc', 'crossref', 'semantic_scholar'].map(id => ({ id, status: 'unavailable' }));
  assert.equal(diagnoseDiscoveryQuery({ results: [], source_status: sources }).provider_availability, 0);
  assert.throws(() => diagnoseDiscoveryQuery({ results: [], source_status: [...sources, sources[0]] }));
});

test('v2 query bank contains ten distinct queries per requested discipline and one anchor each', async () => {
  const bank = JSON.parse(await readFile(new URL('../benchmarks/discovery/queries.v2.json', import.meta.url), 'utf8'));
  assert.equal(bank.version, '2.0');
  assert.equal(bank.queries.length, 50);
  assert.equal(new Set(bank.queries.map(q => q.id)).size, 50);
  const domains = ['medicine', 'engineering', 'computer_science', 'natural_sciences', 'social_sciences'];
  for (const domain of domains) {
    const group = bank.queries.filter(q => q.domain === domain);
    assert.equal(group.length, 10);
    const anchors = group.filter(q => q.intent === 'known_item');
    assert.equal(anchors.length, 1);
    assert.ok(anchors[0].anchor.doi || anchors[0].anchor.arxiv);
    assert.match(anchors[0].anchor.url, /^https:\/\//);
  }
});

test('known item rank distinguishes exact identifier hit, miss and not applicable', () => {
  const anchor = { arxiv: '1706.03762' };
  const fake = { id: 'fake', url: 'https://arxiv.org.example/abs/1706.03762' };
  const real = { id: 'real', url: 'https://arxiv.org/abs/1706.03762v7' };
  assert.equal(diagnoseDiscoveryQuery({ results: [fake, real], anchor }).known_item_rank_at_10, 2);
  assert.equal(diagnoseDiscoveryQuery({ results: [fake], anchor }).known_item_rank_at_10, 0);
  assert.equal(diagnoseDiscoveryQuery({ results: [real] }).known_item_rank_at_10, null);
  const doiAnchor = { doi: '10.1234/fixture' };
  assert.equal(diagnoseDiscoveryQuery({ results: [{ doi: '10.1234/FIXTURE' }], anchor: doiAnchor }).known_item_rank_at_10, 1);
});

test('known item failure, degraded miss, and complete miss have different denominators', () => {
  const anchor = { doi: '10.1234/fixture' };
  const yes = ['openalex', 'arxiv', 'europe_pmc', 'crossref', 'semantic_scholar'].map(id => ({ id, status: 'available' }));
  const no = yes.map(s => ({ ...s, status: 'unavailable' }));
  const partial = [...yes.slice(0, 4), no[4]];
  const result = { doi: '10.1234/fixture' };
  const d = (results, source_status) => diagnoseDiscoveryQuery({ results, source_status, anchor });
  const rows = [d([result], yes), d([], yes), d([], partial), d([], no), d([result], partial)];
  assert.deepEqual(rows.map(r => r.known_item_status), ['hit','miss','indeterminate_miss','not_evaluable','hit']);
  assert.equal(rows[3].known_item_rank_at_10, null);
  const summary = summarizeKnownItems(rows);
  assert.equal(summary.anchors_attempted, 5);
  assert.equal(summary.complete_provider_queries, 2);
  assert.equal(summary.hit_rate_at_10, 0.5);
  assert.equal(summary.mrr_at_10, 0.5);
  assert.equal(summarizeKnownItems([rows[3]]).mrr_at_10, null);
});

test('frozen synthetic comparative pool and operational diagnostics stay separate', () => {
  const a = { id: 'synthetic-a', title: 'Synthetic A' };
  const b = { id: 'synthetic-b', title: 'Synthetic B' };
  const c = { id: 'synthetic-c', title: 'Synthetic C' };
  const candidate_pool = [a,b,c];
  const judgments = candidate_pool.map((r,i) => ({record_id: canonicalRecordId(r), grade: [1,2,2][i]}));
  const results = [a,b,a];
  const score = evaluateQuery({results,candidate_pool,judgments});
  const diagnostics = diagnoseDiscoveryQuery({results,candidate_pool});
  assert.equal(score.precision_at_5, 0.2);
  assert.equal(score.precision_at_10, 0.1);
  assert.ok(Math.abs(score.ndcg_at_10 - 0.5364180057596336) < 1e-12);
  assert.equal(diagnostics.exact_identity_duplicates, score.duplicates_at_10);
  assert.equal('precision_at_5' in diagnostics, false);
  assert.throws(() => evaluateQuery({results,candidate_pool,judgments: judgments.slice(0,2)}));
});

test('expanded anchor bank is separate, 15 unique IDs and three per discipline', async () => {
  const bank = JSON.parse(await readFile(new URL('../benchmarks/discovery/queries.anchors-v1.json', import.meta.url), 'utf8'));
  assert.equal(bank.queries.length, 15);
  assert.equal(new Set(bank.queries.map(q => q.id)).size, 15);
  assert.equal(new Set(bank.queries.map(q => q.anchor.doi || q.anchor.arxiv)).size, 15);
  for (const domain of ['medicine','engineering','computer_science','natural_sciences','social_sciences']) {
    assert.equal(bank.queries.filter(q => q.domain === domain).length, 3);
  }
});

test('incomplete or unexpected provider reports never enter complete-coverage metrics', () => {
  const sources = ['openalex', 'arxiv', 'europe_pmc', 'crossref', 'semantic_scholar'].map(id => ({ id, status: 'available' }));
  const anchor = { doi: '10.1234/fixture' };
  const query = { results: [], anchor, source_status: sources.slice(0, 4) };
  const incomplete = diagnoseDiscoveryQuery(query);
  assert.equal(incomplete.provider_coverage, 'unknown');
  assert.equal(incomplete.provider_availability, null);
  assert.equal(incomplete.zero_result_search, null);
  assert.equal(incomplete.known_item_status, 'indeterminate_miss');
  assert.deepEqual(incomplete.missing_provider_ids, ['semantic_scholar']);
  assert.equal(incomplete.expected_providers, 5);
  assert.equal(incomplete.attempted_providers, 4);
  const extra = diagnoseDiscoveryQuery({ ...query, source_status: [...sources, { id: 'unexpected', status: 'available' }] });
  assert.equal(extra.provider_coverage, 'unknown');
  assert.deepEqual(extra.unexpected_provider_ids, ['unexpected']);
  const hit = diagnoseDiscoveryQuery({ ...query, results: [{ doi: '10.1234/fixture' }] });
  assert.equal(hit.known_item_status, 'hit');
  assert.equal(hit.known_item_reciprocal_rank_at_10, null);
  assert.equal(summarizeKnownItems([incomplete, extra, hit]).complete_provider_queries, 0);
  assert.equal(summarizeKnownItems([incomplete, extra, hit]).hit_rate_at_10, null);
  const complete = diagnoseDiscoveryQuery({ ...query, source_status: sources });
  assert.equal(complete.provider_coverage, 'complete');
  assert.equal(complete.provider_availability, 1);
  assert.equal(complete.zero_result_search, true);
  assert.equal(complete.known_item_status, 'miss');
});
