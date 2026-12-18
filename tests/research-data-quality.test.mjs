import test from 'node:test';
import assert from 'node:assert/strict';
import { auditResearchDataQuality, prepareQualityAuditExport } from '../src/lib/research-data-quality.mjs';

test('calculates exact missingness, complete cases and descriptive percentages', () => {
  const audit = auditResearchDataQuality({
    headers: ['Age', 'Group', 'Notes'],
    rows: [['20', 'A', ''], ['21', '', 'ok'], ['21', 'A', 'ok'], ['21', 'A', 'ok']],
  });
  assert.equal(audit.totalRows, 4);
  assert.equal(audit.columnCount, 3);
  assert.equal(audit.completeRows, 2);
  assert.equal(audit.incompleteRows, 2);
  assert.equal(audit.identicalAdditionalRows, 1);
  assert.deepEqual(audit.columns.map(item => item.missing), [0, 1, 1]);
  assert.equal(audit.columns[1].missingPercent, 25);
  assert.match(audit.disclaimer, /No data were changed/);
});

test('recognizes blank and whitespace-only cells without interpreting numeric zero as missing', () => {
  const audit = auditResearchDataQuality({
    headers: ['X', 'Y'],
    rows: [['0', ' '], ['', '0'], ['\t', '']],
  });
  assert.equal(audit.completeRows, 0);
  assert.equal(audit.entirelyMissingRows, 1);
  assert.equal(audit.columns[0].present, 1);
  assert.equal(audit.columns[1].present, 1);
});

test('flags all-missing or constant columns but makes no statistical inferences', () => {
  const audit = auditResearchDataQuality({
    headers: ['all_missing', 'constant'],
    rows: [['', 'same'], ['', 'same']],
  });
  assert.equal(audit.columns[0].allMissing, true);
  assert.equal(audit.columns[1].constantAmongPresent, true);
  assert.ok(audit.notes.some(note => /no observed values/.test(note)));
  assert.ok(audit.notes.some(note => /only one observed/.test(note)));
  assert.equal('pValue' in audit, false);
});

test('handles empty and malformed input without division by zero', () => {
  const audit = auditResearchDataQuality({ headers: ['A'], rows: [] });
  assert.equal(audit.columns[0].missingPercent, 0);
  assert.equal(audit.completeRows, 0);
  assert.equal(audit.incompleteRows, 0);
  assert.equal(audit.identicalAdditionalRows, 0);
});

test('quality export masks both a small missing count and its complement', () => {
  const audit = auditResearchDataQuality({headers:['A','B'],rows:Array.from({length:10},(_,i)=>[i===0?'':String(i),i===0?'observed':''])});
  const result = prepareQualityAuditExport(audit,5);
  assert.deepEqual(result.columns.map(c=>[c.present,c.missing,c.missingPercent]),[[null,null,null],[null,null,null]]);
  assert.equal(result.columns[0].constantAmongPresent,null);
  assert.equal(result.columns[1].allMissing,null);
  assert.deepEqual(result.notes,[]);
  assert.equal(result.totalRows,10);
  assert.equal(audit.columns[0].missing,1);
});
test('quality export preserves valid zero and sufficiently large complementary counts',()=>{
  const audit = auditResearchDataQuality({headers:['A','B'],rows:Array.from({length:10},(_,i)=>[String(i),i<5?'':'x'])});
  const result=prepareQualityAuditExport(audit,5);
  assert.deepEqual(result.columns.map(c=>[c.present,c.missing,c.missingPercent]),[[10,0,0],[5,5,50]]);
  assert.equal(result.completeRows,5);
  assert.equal(result.incompleteRows,5);
});
test('small datasets mask even zero counts when their complement is small',()=>{
  const audit=auditResearchDataQuality({headers:['A'],rows:[['1'],['2']]});
  const result=prepareQualityAuditExport(audit,5);
  assert.equal(result.completeRows,null);
  assert.equal(result.incompleteRows,null);
  assert.equal(result.identicalAdditionalRows,null);
  assert.equal(result.totalRows,2,'dimensions remain explicitly unmasked');
});
test('k=1 retains exact descriptive counts and flags, invalid settings fail closed',()=>{
  const audit=auditResearchDataQuality({headers:['A'],rows:[['x'],['x'],['']]});
  const result=prepareQualityAuditExport(audit,1);
  assert.deepEqual(result.columns,audit.columns);
  assert.deepEqual(result.notes,audit.notes);
  assert.equal(result.identicalAdditionalRows,audit.identicalAdditionalRows);
  for(const k of [0,1.5,'5',Infinity,10001]) assert.throws(()=>prepareQualityAuditExport(audit,k),/Invalid quality export cell size/);
  assert.throws(()=>prepareQualityAuditExport({...audit,completeRows:1},5),/Inconsistent quality row counts/);
});


test('structural CSV defects are rejected instead of counted as missing or observed data', () => {
  for (const dataset of [
    null, {}, { headers: [], rows: [] }, { headers: Array(1), rows: [] },
    { headers: ['A'], rows: Array(1) }, { headers: ['A'], rows: [null] },
    { headers: ['A'], rows: ['text'] }, { headers: ['A'], rows: [[]] },
    { headers: ['A'], rows: [['one', 'extra']] },
    { headers: ['A'], rows: [Array(1)] }, { headers: ['A'], rows: [[null]] },
    { headers: ['A'], rows: [[false]] }, { headers: ['A'], rows: [[{ value: 'x' }]] },
  ]) assert.throws(() => auditResearchDataQuality(dataset), /Invalid quality audit dataset/);
  const audit = auditResearchDataQuality({ headers: ['A', 'B'], rows: [['0', ''], [' ', '0'], ['', '']] });
  assert.equal(audit.totalRows, 3);
  assert.equal(audit.completeRows, 0);
  assert.equal(audit.entirelyMissingRows, 1);
  assert.deepEqual(audit.columns.map(column => [column.present, column.missing]), [[1, 2], [1, 2]]);
  assert.ok(audit.columns.every(column => column.present + column.missing === audit.totalRows));
});


test('quality exports reject malformed or internally inconsistent audit summaries before masking', () => {
  const audit = auditResearchDataQuality({ headers: ['A', 'B'], rows: [['1', ''], ['2', 'x'], ['', '']] });
  for (const patch of [
    { columnCount: 1 }, { columns: Array(2) }, { columns: [null, audit.columns[1]] },
    { notes: Array(1) }, { notes: [123] },
    { entirelyMissingRows: 3 }, { identicalAdditionalRows: 3 },
    { completeRows: 2, incompleteRows: 1 },
    { columns: [{ ...audit.columns[0], column: ['A'] }, audit.columns[1]] },
    { columns: [{ ...audit.columns[0], allMissing: true }, audit.columns[1]] },
    { columns: [audit.columns[0], { ...audit.columns[1], constantAmongPresent: true }] },
  ]) {
    for (const k of [1, 5]) assert.throws(() => prepareQualityAuditExport({ ...audit, ...patch }, k), /Invalid quality|Inconsistent quality/);
  }
  assert.deepEqual(prepareQualityAuditExport(audit, 1).columns, audit.columns);
  assert.deepEqual(prepareQualityAuditExport(audit, 5).columns.map(c => [c.present, c.missing]), [[null, null], [null, null]]);
});
