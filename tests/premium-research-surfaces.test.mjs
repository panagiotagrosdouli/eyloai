import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
test('shared publication visual surfaces retain source links and saved record actions', () => {
  for (const path of ['pages/Library.jsx','components/discovery/DiscoveryResults.jsx']) {
    const source = read(path);
    assert.ok(source.includes('premium-publication-card'));
    assert.ok(source.includes('premium-publication-title'));
    assert.ok(source.includes('SourceRecordDetails'));
    assert.ok(source.includes('PaperSummary'));
  }
  assert.ok(read('pages/Library.jsx').includes('ProjectLinkControl'));
});
test('project cards retain open, research, decision and remove operations', () => {
  const projects = read('pages/Projects.jsx');
  for (const marker of ['premium-project-card-actions','deleteProject(p.id, e)','Research journey','Decision workspace']) assert.ok(projects.includes(marker));
  assert.ok(read('pages/ProjectDetail.jsx').includes('premium-tabstrip'));
  assert.ok(read('pages/ProjectDetail.jsx').includes('onClick={saveProject}'));
});
test('reading desk keeps the original evidence and question actions', () => {
  const reader = read('components/eyra/PaperSummary.jsx');
  for (const marker of ['premium-paper-reader','Check a claim','Use accessible full text','onClick={generate}','premium-reader-evidence-grid']) assert.ok(reader.includes(marker));
});
