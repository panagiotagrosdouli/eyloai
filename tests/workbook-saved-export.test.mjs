import test from 'node:test';
import assert from 'node:assert/strict';
import { blankSheet, sheetCsv } from '../src/lib/product-utilities.mjs';
import { addWorkbookSheet, replaceWorkbookSheet, removeWorkbookSheet, savedWorkbookMatchesDraft, requireSavedWorkbookExport } from '../src/lib/multi-sheet-workbook.mjs';

function fixture() {
  const first = blankSheet();
  first.rows[0][0] = 'first dataset';
  const multi = addWorkbookSheet(first);
  const second = structuredClone(multi.sheets[1]);
  second.rows[0][0] = 'second dataset';
  return replaceWorkbookSheet(multi, 1, second);
}

test('saved CSV selection exports only the exact selected saved sheet', () => {
  const saved = fixture();
  const draft = structuredClone(saved);
  const result = requireSavedWorkbookExport(saved, draft, 1);
  assert.strictEqual(result.sheet, saved.sheets[1]);
  assert.match(sheetCsv(result.sheet, true), /second dataset/);
  assert.doesNotMatch(sheetCsv(result.sheet, true), /first dataset/);
  assert.throws(() => requireSavedWorkbookExport(saved, draft, 2), /Choose a saved sheet/);
  assert.throws(() => requireSavedWorkbookExport(saved, draft, -1), /Choose a saved sheet/);
});

test('unsaved added, removed, renamed and edited sheets cannot export another saved sheet by index', () => {
  const saved = fixture();
  const renamed = structuredClone(saved);
  renamed.sheets[0].title = 'New name';
  const edited = structuredClone(saved);
  edited.sheets[0].rows[0][0] = 'unsaved value';
  for (const draft of [addWorkbookSheet(saved), removeWorkbookSheet(saved, 0), renamed, edited]) {
    assert.equal(savedWorkbookMatchesDraft(saved, draft), false);
    assert.throws(() => requireSavedWorkbookExport(saved, draft, 0), /Save your workbook/);
  }
  const newSaved = removeWorkbookSheet(saved, 0);
  assert.equal(requireSavedWorkbookExport(newSaved, structuredClone(newSaved), 0).sheet.rows[0][0], 'second dataset');
});

test('legacy single-sheet exports remain available and an unsaved promotion does not fall back', () => {
  const saved = blankSheet();
  assert.strictEqual(requireSavedWorkbookExport(saved, structuredClone(saved), 0).sheet, saved);
  assert.throws(() => requireSavedWorkbookExport(saved, addWorkbookSheet(saved), 1), /Save your workbook/);
});
