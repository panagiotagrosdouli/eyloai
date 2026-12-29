import test from 'node:test';
import assert from 'node:assert/strict';
import { citationText, sourceStance, withSourceAnnotation } from '../src/lib/project-sources.mjs';
import { buildProjectSteps } from '../src/lib/home/workspace-summary.mjs';

test('judging one source keeps every other recorded field', () => {
  const matrix = { research_question: 'q', selected_paper_ids: ['a'], annotations: { a: { findings: 'f' }, b: { note: 'n' } } };
  const next = withSourceAnnotation(matrix, 'a', { stance: 'supports' }, 'now');
  assert.deepEqual(next, { research_question: 'q', selected_paper_ids: ['a'], annotations: { a: { findings: 'f', stance: 'supports' }, b: { note: 'n' } }, updated_at: 'now' });
  assert.equal(matrix.annotations.a.stance, undefined);
  assert.equal(sourceStance(next.annotations, 'a'), 'supports');
  assert.equal(sourceStance({ a: { stance: 'proven' } }, 'a'), '');
});

test('citation text uses only recorded fields', () => {
  assert.equal(citationText({ title: 'T.', authors: 'A', year: 2020, doi: 'https://doi.org/10.1/x' }), 'A. (2020). T. https://doi.org/10.1/x');
  assert.equal(citationText({}), 'Untitled paper');
});

test('project steps are done only when recorded', () => {
  const project = { id: 'p', goal: 'g', evidence_matrix: { annotations: { a: { stance: 'context' } } } };
  const steps = buildProjectSteps(project, [{ id: 'a', project_id: 'p' }, { id: 'b', project_id: 'p' }, { id: 'c', project_id: 'other' }]);
  assert.deepEqual(steps.map(step => step.done), [true, true, false, false]);
  assert.equal(steps[2].info, '1 of 2 checked');
  assert.equal(buildProjectSteps(project, null)[1].info, 'Unavailable');
});
