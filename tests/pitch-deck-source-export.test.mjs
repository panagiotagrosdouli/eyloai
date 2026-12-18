import test from 'node:test';
import assert from 'node:assert/strict';
import { pitchDeckSourceRecords } from '../src/lib/pitch-deck-evidence.mjs';
import { buildResearchReport } from '../src/lib/research-report-export.mjs';
test('export preserves model citation IDs even when retrieved records have different IDs', () => {
  const sources = pitchDeckSourceRecords([{ id: 'database-id', source_id: 'old-id', title: 'Paper', url: 'https://example.org/paper' }], [{ id: 'grant-id', title: 'Funding', source_url: 'https://example.org/grant' }]);
  const report = JSON.parse(buildResearchReport({ tool: 'pitch-deck', query: 'Concept', analysis: { slides: [{ evidence_ids: ['P1', 'F1'] }] }, sources }));
  assert.deepEqual(report.sources.map(source => source.reference), ['P1', 'F1']);
  assert.equal(report.sources[1].url, 'https://example.org/grant');
});
test('pitch deck source manifest respects retrieval limits', () => {
  const records = Array.from({ length: 20 }, (_, i) => ({ id: String(i) }));
  const sources = pitchDeckSourceRecords(records, records);
  assert.equal(sources.length, 18);
  assert.equal(sources[9].source_id, 'P10');
  assert.equal(sources[17].source_id, 'F8');
});
