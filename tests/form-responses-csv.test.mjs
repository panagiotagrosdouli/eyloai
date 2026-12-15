import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkbenchRecord, formResponsesCsv, validateFormAnswers, applyPrivateFormResponse } from '../src/lib/product-workbench.mjs';
const id = '00000000-0000-4000-8000-000000000001';
function form() {
  const record = createWorkbenchRecord('forms',id);
  return {...record,title:'Survey',definition:'Name | text | required\nCount | number | optional',responses:[]};
}
test('form CSV exports stable response IDs, quoted labels and multiline answers, escaping formulas', () => {
  const record=form();
  record.responses=[{id,definition:record.definition,answers:{field_0:'=HYPERLINK("evil")\nnext, line',field_1:'-2'}}];
  const csv=formResponsesCsv(record);
  assert.ok(csv.startsWith('"Response ID","Name","Count"\r\n'));
  assert.ok(csv.includes('"\'=HYPERLINK(""evil"")\nnext, line"'));
  assert.ok(csv.includes('"\'-2"'));
  assert.equal(formResponsesCsv(form()),'"Response ID","Name","Count"\r\n');
});
test('form CSV fails on changed definitions, missing required answers or invalid date/number', () => {
  const record=form();
  record.responses=[{id,definition:'Changed',answers:{field_0:'a'}}];
  assert.throws(()=>formResponsesCsv(record),/unchanged definition/);
  record.responses[0].definition=record.definition;
  record.responses[0].answers={field_0:'a',field_1:'NaN'};
  assert.throws(()=>formResponsesCsv(record),/must be a number/);
});

test('form responses reject unknown fields and implicit value coercion', () => {
  const definition = form().definition;
  for (const bad of [null, [], {field_0: {}}, {field_0: true}, {field_0:'Alice', field_1:2}, {field_0:'Alice', unexpected:'private'}]) {
    assert.throws(() => validateFormAnswers(definition,bad), /match the defined fields/);
  }
  assert.deepEqual(validateFormAnswers(definition,{field_0:' Alice '}),{field_0:'Alice',field_1:''});
});
test('response draft is bound to the exact form identity and definition', () => {
  const record = form(), doc = {version:1,records:[record]};
  const target = {id:record.id,definition:record.definition};
  const date = '2026-12-13T10:00:00Z';
  const next = applyPrivateFormResponse(doc,target,{field_0:'Alice'},id,date);
  assert.equal(next.records[0].responses[0].answers.field_0,'Alice');
  assert.equal(doc.records[0].responses.length,0);
  assert.throws(() => applyPrivateFormResponse(doc,{...target,definition:'Different'}, {field_0:'Alice'},id,date),/form changed/);
  assert.throws(() => applyPrivateFormResponse({...doc,records:[]},target,{field_0:'Alice'},id,date),/form changed/);
  assert.throws(() => applyPrivateFormResponse(next,target,{field_0:'Alice'},id,date),/unique IDs/);
});

test('new responses require a real UTC timestamp without rewriting legacy records', () => {
  const record = form(), doc = { version: 1, records: [record] };
  const target = { id: record.id, definition: record.definition };
  const legacy = { id: 'aaaaaaaa-0000-4000-8000-000000000001', definition: record.definition, answers: { field_0: 'Legacy' } };
  record.responses.push(legacy);
  for (const date of [null, '', 'not-a-date', '2026-02-30T10:00:00Z', '2026-12-13T24:00:00Z', '2026-12-13T10:00:00+02:00']) {
    assert.throws(() => applyPrivateFormResponse(doc, target, { field_0: 'Alice' }, id, date), /UTC creation timestamp/);
  }
  const next = applyPrivateFormResponse(doc, target, { field_0: 'Alice' }, id, '2026-12-13T10:00:00.123Z');
  assert.deepEqual(next.records[0].responses[0], legacy);
  assert.equal(next.records[0].responses[1].created_at, '2026-12-13T10:00:00.123Z');
  assert.throws(() => applyPrivateFormResponse(next, target, { field_0: 'Alice' }, legacy.id.toUpperCase(), '2026-12-13T10:00:00Z'), /unique IDs/);
});
