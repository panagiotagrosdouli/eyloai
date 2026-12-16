import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProjectEyraReport, normalizeProjectPublicQuery, appendProjectEyraSources } from '../src/lib/project-eyra-provenance.mjs';
import { readFileSync } from 'node:fs';

const live = {
  papers: [{ title: 'Verified publication' }],
  researchers: [{ name: 'Verified researcher' }],
  opportunities: [{ title: 'Official call' }],
  hasLiveEvidence: true,
};

test('project research report accepts IDs grounded in the exact retrieved evidence set', () => {
  const text = 'Verified paper [P1], researcher [R1] and grant [F1]';
  assert.equal(validateProjectEyraReport(text, live), text);
});

test('invented or out-of-range source IDs cannot enter saved research analysis', () => {
  for (const text of ['Invented paper [P2]', 'Invented researcher [R3]', 'Unretrieved institution [I1]', 'Imaginary call [F9]']) {
    assert.throws(() => validateProjectEyraReport(text, live), /unverified source ID/);
  }
});

test('a sourced claim cannot be saved when the model omits all source IDs', () => {
  assert.throws(() => validateProjectEyraReport('The papers prove a research gap.', live), /omitted source IDs/);
  assert.throws(() => validateProjectEyraReport({ text:'[P1]' }, live), /valid evidence report/);
});

test('workspace-only draft may lack live source IDs but cannot invent one', () => {
  const noLive = { papers: [], researchers: [], opportunities: [], hasLiveEvidence: false };
  assert.equal(validateProjectEyraReport('Workspace-only draft; not externally verified.', noLive),
    'Workspace-only draft; not externally verified.');
  assert.throws(() => validateProjectEyraReport('Fabricated external citation [P1]', noLive), /unverified/);
});

test('Project Detail validates citations before the persisted project write', () => {
  const source = readFileSync(new URL('../src/pages/ProjectDetail.jsx', import.meta.url), 'utf8');
  const validation = source.indexOf('validateProjectEyraReport(result, { papers, researchers, opportunities, hasLiveEvidence })');
  const save = source.indexOf('id, { eyra_analysis: result }, analysisProjectVersion');
  assert.ok(save > 0, 'EYRA report must use the starting project version');
  assert.ok(validation > 0 && save > validation);
});

test('public query is explicit and bounded, never derived from project fields', () => {
  assert.equal(normalizeProjectPublicQuery('  '),'');
  assert.equal(normalizeProjectPublicQuery(' climate adaptation '),'climate adaptation');
  assert.throws(()=>normalizeProjectPublicQuery('x'.repeat(201)),/at most 200/);
  const source=readFileSync(new URL('../src/pages/ProjectDetail.jsx',import.meta.url),'utf8');
  assert.match(source,/const query = normalizeProjectPublicQuery\(publicQuery\)/);
  assert.match(source,/expected_user_id: ownerId/);
  assert.match(source,/analysisProjectVersion, ownerId/);
  assert.match(source,/if \(!active\(\)\) return/);
});
test('source appendix uses actual retrieved records and omits unsafe URLs', () => {
  const report=appendProjectEyraSources('Claim [P1]',{papers:[{title:'Study A',url:'https://example.org/a'},{title:'<img> Study B',url:'https://user:secret@example.com/b'}],researchers:[{name:'Author',profile_url:'javascript:alert(1)'}]});
  assert.match(report,/\[P1\] Study A — https:\/\/example.org\/a/);
  assert.match(report,/\[P2\] &lt;img&gt; Study B — no validated source link/);
  assert.match(report,/\[R1\] Author — no validated source link/);
  assert.doesNotMatch(report,/secret|javascript:|<img>/);
  assert.match(appendProjectEyraSources('Draft',{}),/No live records were retrieved/);
});


test('positional project citations and source registers reject malformed retrieval records', () => {
  for (const [field, label, id] of [
    ['papers', 'title', 'P1'], ['researchers', 'name', 'R1'], ['opportunities', 'title', 'F1'],
  ]) {
    for (const rows of [null, {}, Array(1), [null], [[]], [{}], [{ [label]: ['Fake label'] }],
      [{ [label]: ' ' }], [Object.create({ [label]: 'Inherited label' })]]) {
      const sources = { [field]: rows, hasLiveEvidence: true };
      assert.throws(() => validateProjectEyraReport('Claim [' + id + ']', sources), /Invalid retrieved source records/);
      assert.throws(() => appendProjectEyraSources('Claim [' + id + ']', sources), /Invalid retrieved source records/);
    }
    const valid = { [field]: [{ [label]: 'Retrieved record' }] };
    assert.equal(validateProjectEyraReport('Claim [' + id + ']', valid), 'Claim [' + id + ']');
    assert.throws(() => validateProjectEyraReport('Uncited claim', valid), /omitted source IDs/);
    assert.ok(appendProjectEyraSources('Claim [' + id + ']', valid).includes('- [' + id + '] Retrieved record'));
  }
  const sparse = { papers: [{ title: 'First' }, , { title: 'Third' }] };
  assert.throws(() => validateProjectEyraReport('Claim [P3]', sparse), /Invalid retrieved source records/);
  const papers = Array.from({ length: 11 }, (_, i) => ({ title: 'Record ' + (i + 1) }));
  assert.equal(validateProjectEyraReport('Claim [P10]', { papers }), 'Claim [P10]');
  assert.throws(() => validateProjectEyraReport('Claim [P11]', { papers }), /unverified source ID/);
  assert.ok(!appendProjectEyraSources('Claim [P10]', { papers }).includes('- [P11]'));
});
