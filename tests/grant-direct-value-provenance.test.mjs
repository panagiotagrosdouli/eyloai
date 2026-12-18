import test from 'node:test';
import assert from 'node:assert/strict';
import { GRANT_REQUIREMENT_FIELDS, validateGrantRequirements } from '../src/lib/grant-proposal-workflow.mjs';

const listFields = new Set(['eligibility','evaluation_criteria','required_sections','page_limits','formatting','budget_constraints','required_attachments']);
function fixture(id, value, quote, classification = 'direct') {
  const raw = Object.fromEntries(GRANT_REQUIREMENT_FIELDS.map(({id: key}) => {
    const item = key === id ? {value, classification, evidence_quote: quote, section_or_page: ''}
      : {value:'', classification:'missing', evidence_quote:'', section_or_page:''};
    return [key, listFields.has(key) ? [item] : item];
  }));
  return () => validateGrantRequirements(raw, quote);
}

test('direct dates and limits cannot cite a substring of a different numeric value', () => {
  for (const [id,value,quote] of [
    ['deadline','1 December 2027','Deadline: 11 December 2027.'],
    ['page_limits','10 pages','Page limits: 110 pages.'],
    ['formatting','1 point','Formatting: 11 point font.'],
    ['budget_constraints','100','Budget: 100.50.'],
    ['budget_constraints','50','Budget: 100.50.'],
    ['page_limits','10','Page limit: 1 010.'],
  ]) assert.throws(fixture(id,value,quote), /grant_requirement_value_unverified/);
});
test('direct monetary evidence must contain the complete formatted amount', () => {
  for (const [value,quote] of [['€100','Budget: €1000.'],['€100','Budget: €100 million.'],['EUR 100','Budget: EUR 100.50.'],['100 EUR','Budget: 1000 EUR.']]) {
    assert.throws(fixture('budget_constraints',value,quote), /grant_requirement_value_unverified/);
  }
  assert.doesNotThrow(fixture('budget_constraints','€100,000','Budget: €100,000.'));
  assert.doesNotThrow(fixture('budget_constraints','€100','Budget: €1000 overall, €100 travel.'));
});
test('exact extracted values remain accepted, inferred interpretations stay explicitly inferred', () => {
  assert.doesNotThrow(fixture('deadline','1 December 2027','Deadline: 1 December 2027.'));
  assert.doesNotThrow(fixture('page_limits','10 pages','Page limits: 10 pages.'));
  assert.doesNotThrow(fixture('eligibility','Public universities','Public universities may apply.'));
  const result = fixture('eligibility','Academic institution likely eligible','Public universities may apply.','inferred')();
  assert.equal(result.eligibility[0].classification,'inferred');
});
