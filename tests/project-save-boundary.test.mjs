import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeProjectSaveForOpenProject } from '../src/lib/project-save-boundary.mjs';

test('a save for the currently open project merges its verified returned fields', () => {
  const current = { id: 'project-a', title: 'Before', status: 'active' };
  const saved = { id: 'project-a', title: 'After' };
  assert.deepEqual(mergeProjectSaveForOpenProject(current, saved, 'project-a'), {
    id: 'project-a', title: 'After', status: 'active',
  });
});

test('a late save response cannot overwrite another project or initialize an unloaded page', () => {
  const current = { id: 'project-b', title: 'Current project' };
  const lateSave = { id: 'project-a', title: 'Previous project' };
  assert.equal(mergeProjectSaveForOpenProject(current, lateSave, 'project-a'), current);
  assert.equal(mergeProjectSaveForOpenProject(null, lateSave, 'project-a'), null);
  assert.equal(mergeProjectSaveForOpenProject(current, { id: 'project-b', title: 'Unexpected' }, 'project-a'), current);
});
