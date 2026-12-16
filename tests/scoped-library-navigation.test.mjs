import test from 'node:test';
import assert from 'node:assert/strict';
import { getWorkspaceNavigation, advanceWorkspaceTrail } from '../src/lib/navigation/workspace-navigation.mjs';

const project = '10000000-0000-0000-0000-000000000001';
const paper = '20000000-0000-4000-8000-000000000001';
const query = '?project_id=' + project + '&focus=' + paper;

test('direct project Library uses the exact project parent, without exposing record IDs in labels', () => {
  const navigation = getWorkspaceNavigation('/library', query);
  assert.equal(navigation.backPath, '/projects/' + project);
  assert.equal(navigation.backLabel, 'Project');
  assert.deepEqual(navigation.crumbs, [
    { label: 'My workspace', path: '/projects' },
    { label: 'Project', path: '/projects/' + project },
    { label: 'Library', path: null },
  ]);
  assert.doesNotMatch(navigation.crumbs.map(crumb => crumb.label).join('/'), /[0-9]/);
});

test('normal UUIDs and encoded query values retain the exact project parent', () => {
  const id = '123e4567-e89b-42d3-a456-426614174000';
  for (const search of ['?project_id=' + id, '?project_id=' + id.replaceAll('-', '%2D')]) {
    assert.equal(getWorkspaceNavigation('/library', search).backPath, '/projects/' + id);
  }
});

test('missing, malformed and ambiguous selectors retain the existing safe fallback', () => {
  for (const search of ['', '?focus=' + paper, '?project_id=', '?project_id=../settings', '?project_id=%2F%2Fevil.example', '?project_id=' + project + '&project_id=' + project, '?project_id=' + project + '&project_id=']) {
    const navigation = getWorkspaceNavigation('/library', search);
    assert.equal(navigation.backPath, '/projects');
    assert.equal(navigation.crumbs.length, 2);
  }
});

test('unrelated routes are not given a project parent', () => {
  assert.equal(getWorkspaceNavigation('/learn', query).backPath, '/home');
  assert.equal(getWorkspaceNavigation('/settings', query).backPath, '/home');
});

test('the existing navigation trail preserves the exact preceding scoped research URL', () => {
  const prior = '/research-journey?project_id=' + project;
  const destination = '/library' + query;
  const trail = advanceWorkspaceTrail([prior], destination);
  assert.equal(trail.at(-2), prior);
  assert.deepEqual(advanceWorkspaceTrail(trail, prior), [prior]);
});
