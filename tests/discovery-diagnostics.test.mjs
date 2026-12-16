import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { diagnoseDiscoveryQuery } from '../scripts/lib/discovery-diagnostics.mjs';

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
  const s = { id: 'example', status: 'unavailable' };
  assert.equal(diagnoseDiscoveryQuery({ results: [], source_status: [s] }).provider_availability, 0);
  assert.throws(() => diagnoseDiscoveryQuery({ results: [], source_status: [s, s] }));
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
