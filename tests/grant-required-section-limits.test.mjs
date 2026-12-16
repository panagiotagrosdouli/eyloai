import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRANT_REQUIREMENT_FIELDS, grantCriticalRequirementIds, grantRequiredSections,
  validateGrantRequirements, hasConfirmedCriticalGrantRequirements,
  grantReviewSnapshot, buildGrantProposalInstructions,
} from '../src/lib/grant-proposal-workflow.mjs';

const listFields = new Set(['eligibility', 'evaluation_criteria', 'required_sections', 'page_limits', 'formatting', 'budget_constraints', 'required_attachments']);
function fixture(names) {
  const sectionText = names.join('; ');
  const source = 'Official call text. ' + sectionText;
  const requirements = Object.fromEntries(GRANT_REQUIREMENT_FIELDS.map(({ id }) => {
    const item = id === 'required_sections'
      ? { value: sectionText, classification: 'direct', evidence_quote: sectionText, section_or_page: '' }
      : { value: '', classification: 'missing', evidence_quote: '', section_or_page: '' };
    return [id, listFields.has(id) ? [item] : item];
  }));
  const context = { source_name: 'fixture.txt', source_text: source, requirements, applicant_information: '', confirmed: true, confirmed_requirement_ids: grantCriticalRequirementIds(requirements) };
  context.review_snapshot = grantReviewSnapshot(context);
  return context;
}

test('all 30 distinct supported call sections retain their full names and order', () => {
  const names = Array.from({ length: 30 }, (_, i) => 'Section ' + (i + 1));
  names[29] = 'Z'.repeat(200);
  const c = fixture(names);
  const validated = validateGrantRequirements(c.requirements, c.source_text);
  assert.deepEqual(grantRequiredSections(validated).map(s => s.name), names);
  assert.equal(hasConfirmedCriticalGrantRequirements(c), true);
  assert.ok(buildGrantProposalInstructions({ requirements: validated }).includes(JSON.stringify(names)));
});

test('31 distinct sections cannot be silently reduced to 30', () => {
  const c = fixture(Array.from({ length: 31 }, (_, i) => 'Section ' + (i + 1)));
  assert.throws(() => grantRequiredSections(c.requirements), /grant_required_sections_limit/);
  assert.throws(() => validateGrantRequirements(c.requirements, c.source_text), /grant_required_sections_limit/);
  assert.equal(hasConfirmedCriticalGrantRequirements(c), false);
  assert.throws(() => buildGrantProposalInstructions({ requirements: c.requirements }), /grant_required_sections_limit/);
});

test('a 201-character mandatory heading cannot be silently shortened', () => {
  const c = fixture(['Excellence', 'X'.repeat(201)]);
  assert.throws(() => grantRequiredSections(c.requirements), /grant_required_sections_limit/);
  assert.throws(() => validateGrantRequirements(c.requirements, c.source_text), /grant_required_sections_limit/);
  assert.equal(hasConfirmedCriticalGrantRequirements(c), false);
});

test('duplicate normalized headings do not consume additional distinct section capacity', () => {
  const names = Array.from({ length: 30 }, (_, i) => 'Section ' + (i + 1));
  const c = fixture([...names, 'section 1', 'Section 2']);
  assert.deepEqual(grantRequiredSections(validateGrantRequirements(c.requirements, c.source_text)).map(s => s.name), names);
  assert.equal(hasConfirmedCriticalGrantRequirements(c), true);
});
