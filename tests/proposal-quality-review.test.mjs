import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewProposalDraft } from '../src/lib/proposal-quality-review.mjs';
import { METHODOLOGY_TOPICS, PROPOSAL_SECTIONS } from '../src/lib/research-proposal-studio.mjs';

const paper = { id: 'selected-1' };
const completeSections = PROPOSAL_SECTIONS.map(({ id }) => ({ section_id: id, status: 'drafted', claims: [{ text: 'Researcher supplied a working plan for review.', kind: 'proposal', source_ids: [] }] }));
const methods = Object.fromEntries(METHODOLOGY_TOPICS.map(({ id }) => [id, { status: 'drafted', claims: [{ text: 'Researcher supplied a working plan for review.', kind: 'proposal', source_ids: [] }] }]));

test('proposal QC checks structure and flags unresolved scientific support for human review', () => {
  const findings = reviewProposalDraft({ sections: completeSections, methodologyPlan: methods, papers: [paper] });
  assert.equal(findings.length, 10);
  assert.equal(findings.find(item => item.pass === 'A').status, 'passed');
  assert.equal(findings.find(item => item.pass === 'C').status, 'human_review_required');
  assert.match(findings.find(item => item.pass === 'C').details, /cannot establish/);
  assert.equal(findings.find(item => item.pass === 'J').status, 'not_applicable');
});

test('proposal QC checks source identifiers in methodology claims as well as proposal sections', () => {
  const methodologyPlan = structuredClone(methods);
  methodologyPlan.validation.claims = [{ source_ids: ['fabricated-source'] }];
  const findings = reviewProposalDraft({ sections: completeSections, methodologyPlan, papers: [paper] });
  assert.equal(findings.find(item => item.pass === 'D').status, 'failed');
});


test('empty sections, missing methodology and unexplained exclusions are not complete', () => {
  const sections = structuredClone(completeSections);
  sections.find(s => s.section_id === 'abstract').claims = [];
  sections.find(s => s.section_id === 'ethical_considerations').claims = [{ text: '   ' }];
  sections.find(s => s.section_id === 'hypotheses').status = 'not_applicable';
  sections.find(s => s.section_id === 'hypotheses').claims = [];
  const methodologyPlan = structuredClone(methods);
  delete methodologyPlan.population_sampling;
  const findings = reviewProposalDraft({ sections, methodologyPlan });
  const a = findings.find(f => f.pass === 'A');
  assert.equal(a.status, 'needs_review');
  assert.match(a.details, /Abstract/);
  assert.match(a.details, /Ethical Considerations/);
  assert.match(a.details, /Testable Hypotheses/);
  const c = findings.find(f => f.pass === 'C');
  assert.equal(c.status, 'needs_review');
  assert.match(c.details, /Population and sampling/);
  assert.equal(findings.find(f => f.pass === 'G').status, 'needs_review');
});

test('duplicate sections cannot silently pass structural review', () => {
  const findings = reviewProposalDraft({ sections: [...completeSections, completeSections[0]], methodologyPlan: methods });
  assert.equal(findings[0].status, 'needs_review');
  assert.match(findings[0].details, /duplicate/);
});

test('Greek objectives and questions participate in lexical screening', () => {
  const sections = structuredClone(completeSections);
  sections.find(s => s.section_id === 'research_questions').claims = [{ text: 'Πώς επηρεάζεται η μνήμη;' }];
  sections.find(s => s.section_id === 'research_objectives').claims = [{ text: 'Μέτρηση της μνήμης και της μνήμης. Μνήμη.' }];
  const finding = reviewProposalDraft({ sections, methodologyPlan: methods }).find(f => f.pass === 'B');
  assert.match(finding.details, /[1-9]\d* shared substantive term/);
  assert.equal(finding.status, 'human_review_required');
});


test('bibliography derives from actual project sources rather than generated claims', () => {
  const sections = structuredClone(completeSections);
  sections.find(s => s.section_id === 'bibliography').claims = [];
  assert.equal(reviewProposalDraft({ sections, methodologyPlan: methods, papers: [paper] })[0].status, 'passed');
  assert.match(reviewProposalDraft({ sections, methodologyPlan: methods })[0].details, /Bibliography/);
});
test('not-applicable rationale is distinct from hidden draft content', () => {
  const sections = structuredClone(completeSections);
  const field = sections.find(s => s.section_id === 'hypotheses');
  field.status = 'not_applicable';
  assert.match(reviewProposalDraft({ sections, methodologyPlan: methods, papers: [paper] })[0].details, /Testable Hypotheses/);
  field.rationale = 'Exploratory qualitative design does not test a prespecified hypothesis.';
  assert.equal(reviewProposalDraft({ sections, methodologyPlan: methods, papers: [paper] })[0].status, 'passed');
});

test('ambiguous duplicate citation IDs and malformed lists cannot pass proposal review', () => {
  const sections = structuredClone(completeSections);
  sections[0].claims=[{text:'A cited result',kind:'source_fact',source_ids:['dup']},{text:'Malformed reference',kind:'source_fact',source_ids:'dup'}];
  const findings=reviewProposalDraft({sections,methodologyPlan:methods,papers:[{id:'dup',doi:'10.1/first'},{id:'dup',doi:'10.1/second'}]});
  assert.equal(findings.find(f=>f.pass==='D').status,'failed');
  assert.match(findings.find(f=>f.pass==='D').details,/ambiguous/);
  assert.match(findings.find(f=>f.pass==='D').details,/malformed/);
  assert.match(findings.find(f=>f.pass==='E').details,/2 have no resolved source ID/);
});
test('large drafts disclose the bounded contradiction screen rather than imply full coverage', () => {
  const sections=structuredClone(completeSections);
  sections[0].claims=Array.from({length:201},()=>({text:'Research working plan',kind:'proposal',source_ids:[]}));
  const finding=reviewProposalDraft({sections,methodologyPlan:methods}).find(f=>f.pass==='F');
  assert.equal(finding.status,'needs_review');assert.match(finding.details,/first 200 claims/);
});


test('separate reproducibility section cannot be credited by the legacy data management section', () => {
  const sections = structuredClone(completeSections).filter(section => section.section_id !== 'reproducibility');
  const finding = reviewProposalDraft({sections,methodologyPlan:methods,papers:[paper]}).find(item=>item.pass==='G');
  assert.equal(finding.status,'needs_review');
  assert.match(finding.details,/data management section is present/);
  assert.match(finding.details,/reproducibility section needs input/);
});
