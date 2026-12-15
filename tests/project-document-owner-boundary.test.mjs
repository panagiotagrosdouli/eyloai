import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workspace = readFileSync(new URL('../src/components/projects/ProjectDocumentWorkspace.jsx', import.meta.url), 'utf8');
const workbench = readFileSync(new URL('../src/pages/ProductWorkbench.jsx', import.meta.url), 'utf8');

test('shared private project workspace resets on account or project changes', () => {
  assert.match(workspace, /if \(!user\?\.id\) return/);
  assert.match(workspace, /key=\{JSON\.stringify\(\[user\.id, props\.id\]\)\}/);
  assert.equal((workspace.match(/Project\.get\(id, ownerId\)/g) || []).length, 2);
  assert.match(workspace, /Project\.updateIfUnchanged\(id, write, project\.updated_date, ownerId\)/);
  assert.match(workspace, /if \(active && alive\.current\)/);
  assert.match(workspace, /active = false; alive\.current = false/);
});

test('spaces auxiliary reads and save validation use expected workspace owner', () => {
  assert.match(workspace, /loadExtras\(saved, doc, ownerId\)/);
  assert.match(workspace, /beforeSave\(project, draft, extras, ownerId\)/);
  assert.match(workbench, /Project\.list\(\s*"-updated_date",\s*1000,\s*ownerId,/);
  assert.match(workbench, /session\.user\.id !== ownerId/);
});

test('thesis auxiliary reads and exports retain the original workspace owner', () => {
  const thesis = readFileSync(new URL('../src/pages/ThesisStudio.jsx', import.meta.url), 'utf8');
  assert.match(workspace, /children\(\{ project, ownerId,/);
  assert.match(thesis, /async function loadNotes\(project, outline, ownerId\)/);
  assert.match(thesis, /async function checkThesisNotes\(project, outline, _extras, ownerId\)/);
  assert.match(thesis, /loadNotes\(project, draft, ownerId\)/);
  assert.match(thesis, /projectId: project.id, ownerId, getSession: getUsableSession/);
  assert.doesNotMatch(thesis, /const saved = readThesis\(project\)/);
});
