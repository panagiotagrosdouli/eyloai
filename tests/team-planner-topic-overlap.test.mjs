import test from 'node:test';
import assert from 'node:assert/strict';
import { annotateTeamCandidates } from '../src/lib/team-planner-topic-overlap.mjs';

const topic = (name, id = 'https://openalex.org/T123') => ({ id, name });

test('literal role overlap uses structured publication topics and preserves provider order', () => {
  const rows = [
    { id: 'a', name: 'Climate scientist', citation_count: 10000, openalex_topics: [topic('Public health')] },
    { id: 'b', openalex_topics: [topic('Épidémiologie climatique'), topic('Climate adaptation', 'https://openalex.org/T456')] },
  ];
  const result = annotateTeamCandidates(rows, [{ role: 'Climate lead', key_skills: ['epidemiologie'] }]);
  assert.deepEqual(result.map(row => row.id), ['a', 'b']);
  assert.equal(result[0].topic_overlap.status, 'no_overlap');
  assert.deepEqual(result[1].topic_overlap.roleMatches, [{ role: 'Climate lead', topics: ['Épidémiologie climatique', 'Climate adaptation'] }]);
  assert.equal(Object.hasOwn(rows[1], 'topic_overlap'), false);
});

test('missing or malformed topics do not become evidence of unsuitability or fit', () => {
  const result = annotateTeamCandidates([
    { research_areas: 'Climate', name: 'Climate', institution: 'Climate University' },
    { openalex_topics: [topic('Climate', 'invalid'), topic('  ')] },
    { openalex_topics: [topic('Climate')] },
  ], [{ role: 'Research lead', key_skills: [{ invented: 'Climate' }] }]);
  assert.deepEqual(result.map(row => row.topic_overlap.status), ['unavailable', 'unavailable', 'no_overlap']);
  assert.deepEqual(annotateTeamCandidates(null, null), []);
});
