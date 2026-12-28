import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildDeterministicExecutiveBriefing, executiveBriefingNoteContent, executiveBriefingNotePayload, verifyExecutiveBriefingNote,
  normalizeExecutiveBriefing,
  normalizeStoredExecutiveBriefing,
} from '../src/lib/executive-briefing.mjs';

test('records-only briefing remains useful and explicit when AI is unavailable', () => {
  const briefing = buildDeterministicExecutiveBriefing({
    user: { full_name: 'Researcher' },
    projects: [{ title: 'Robotics study', goal: 'Evaluate a reproducible baseline', status: 'active' }],
    papers: [{ title: 'Verified paper', url: 'https://doi.org/10.1000/example', source: 'OpenAlex' }],
    funding: [{ title: 'Official call', source_url: 'https://funding.example/call', deadline: '2026-12-01' }],
    generatedAt: '2026-11-15T12:00:00Z',
  });
  assert.equal(briefing.generation_mode, 'records-only');
  assert.match(briefing.weekly_focus, /Robotics study/);
  assert.equal(briefing.new_discoveries.length, 1);
  assert.equal(briefing.funding_alerts.length, 1);
  assert.match(executiveBriefingNoteContent(briefing), /records-only fallback/);
});

test('briefing evidence signals resolve only exact IDs from retrieved records', () => {
  const papers = [
    { title: 'Verified paper', url: 'https://doi.org/10.1000/example', source: 'Crossref' },
  ];
  const funding = [{ title: 'Official call', source_url: 'https://funding.example/call', deadline: '2026-12-01' }];
  const projects = [{ title: 'Saved project', id: 'project-1' }];
  const result = normalizeExecutiveBriefing({
    weekly_focus: 'Review evidence',
    paper_signals: [
      { source_id: 'P1', significance: 'Relevant result' },
      { source_id: 'P01', significance: 'Malformed ID' },
      { source_id: 'P2', significance: 'Out of range' },
      { source_id: 'P1F1', significance: 'Mixed ID' },
    ],
    funding_matches: [
      { source_id: 'F1', action: 'Check eligibility' },
      { source_id: 'F0', action: 'Invalid index' },
    ],
    project_health: [
      { source_id: 'J1', status: 'yellow', note: 'Check the milestone' },
      { source_id: 'J2', status: 'red', note: 'Unknown project' },
      { source_id: 'J1', status: 'unknown', note: 'Invalid status' },
    ],
  }, { papers, funding, projects, generatedAt: '2026-11-15T12:00:00Z' });

  assert.equal(result.new_discoveries.length, 1);
  assert.equal(result.new_discoveries[0].item, 'Verified paper');
  assert.equal(result.new_discoveries[0].source_url, 'https://doi.org/10.1000/example');
  assert.equal(result.funding_alerts.length, 1);
  assert.equal(result.funding_alerts[0].alert, 'Official call');
  assert.deepEqual(result.project_health, [{ project: 'Saved project', status: 'yellow', note: 'Check the milestone' }]);
});

test('briefing normalization bounds text and rejects unsafe source links', () => {
  const result = normalizeExecutiveBriefing({
    strategic_summary: 'x'.repeat(2000),
    paper_signals: [{ source_id: 'P1', significance: 'Evidence' }],
    funding_matches: [{ source_id: 'F1', action: 'Review' }],
  }, {
    papers: [{ title: 'Unsafe URL paper', url: 'javascript:alert(1)' }],
    funding: [{ title: 'Private URL call', source_url: 'https://user:secret@funding.example/call' }],
    generatedAt: '2026-11-15T12:00:00Z',
  });
  assert.equal(result.strategic_summary.length, 1200);
  assert.deepEqual(result.new_discoveries, []);
  assert.deepEqual(result.funding_alerts, []);
});

test('stored briefing snapshots are revalidated before render and Notes export', () => {
  const stored = normalizeStoredExecutiveBriefing({
    generated_at: '2026-11-15T12:00:00Z', weekly_focus: '<script>unsafe</script>',
    _source_counts: { papers: 12, funding: -2 },
    new_discoveries: [{ item: 'Real paper', significance: 'Signal', source_url: 'javascript:bad()' }],
  });
  assert.equal(stored.weekly_focus, '<script>unsafe</script>');
  assert.deepEqual(stored._source_counts, { papers: 12, funding: 0 });
  assert.deepEqual(stored.new_discoveries, []);
  assert.match(executiveBriefingNoteContent(stored), /AI planning suggestions are conditional judgments/);
  assert.throws(() => normalizeStoredExecutiveBriefing({ generated_at: 'yesterday' }));
});

test('Executive Briefing uses owner-scoped canonical Notes and retains current-session recovery', () => {
  const source = readFileSync(new URL('../src/pages/ExecutiveBriefing.jsx', import.meta.url), 'utf8');
  assert.match(source, /Note\.filter\(\{ kind: 'executive_briefing' \}.*ownerId\)/);
  assert.match(source, /Note\.create\(payload, ownerId\)/);
  assert.match(source, /verifyExecutiveBriefingNote\(note, payload, ownerId\)/);
  assert.match(source, /key=\{user.id\}/);
  assert.match(source, /Save to Notes/);
  assert.match(source, /readPrivateResearchCache/);
  assert.match(source, /Check Notes before retrying/);
});
test('exact canonical note receipt confirms owner and briefing snapshot before reporting success', () => {
  const snapshot = normalizeStoredExecutiveBriefing({ generated_at: '2026-11-15T12:00:00Z', weekly_focus: 'Review evidence' });
  const payload = executiveBriefingNotePayload(snapshot);
  const ownerId = 'owner-fixture';
  const saved = { ...payload, id: 'note-fixture', user_id: ownerId, version: 1, updated_date: snapshot.generated_at };
  assert.equal(verifyExecutiveBriefingNote(saved, payload, ownerId), saved);
  for (const row of [{ ...saved, user_id: 'foreign' }, { ...saved, content: 'substituted' }, { ...saved, kind: 'other' }, { ...saved, briefing_payload: { ...snapshot, weekly_focus: 'substituted' } }]) {
    assert.throws(() => verifyExecutiveBriefingNote(row, payload, ownerId));
  }
});

test('briefing receipt accepts JSONB key ordering but rejects changes hidden by normalization', () => {
  const snapshot = normalizeStoredExecutiveBriefing({
    generated_at: '2026-11-15T12:00:00Z',
    weekly_focus: 'Review evidence',
    priority_actions: [{ action: 'First' }, { action: 'Second' }],
  });
  const payload = executiveBriefingNotePayload(snapshot);
  const ownerId = 'owner-fixture';
  const saved = { ...payload, id: 'note-fixture', user_id: ownerId, version: 1, updated_date: snapshot.generated_at };
  const reverseKeys = value => Array.isArray(value) ? value.map(reverseKeys)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reverseKeys(item)])) : value;
  assert.equal(verifyExecutiveBriefingNote({ ...saved, briefing_payload: reverseKeys(snapshot) }, payload, ownerId).id, saved.id);
  const { strategic_summary: omitted, ...missingField } = snapshot;
  assert.equal(omitted, '');
  for (const corrupt of [
    missingField,
    { ...snapshot, weekly_focus: ' Review evidence ' },
    { ...snapshot, _source_counts: { ...snapshot._source_counts, papers: -1 } },
    { ...snapshot, unexpected: 'unverified' },
    { ...snapshot, priority_actions: [...snapshot.priority_actions].reverse() },
    { ...snapshot, generated_at: null },
  ]) assert.throws(() => verifyExecutiveBriefingNote({ ...saved, briefing_payload: corrupt }, payload, ownerId), /could not be confirmed/);
});

test('stored briefing dates reject absent or coerced non-string values', () => {
  for (const generated_at of [undefined, null, 0, true, [], '', ' ', 'invalid']) {
    assert.throws(() => normalizeStoredExecutiveBriefing({ generated_at }), /date is invalid/);
  }
  assert.equal(normalizeStoredExecutiveBriefing({ generated_at: '2026-11-15T12:00:00Z' }).generated_at, '2026-11-15T12:00:00.000Z');
});
