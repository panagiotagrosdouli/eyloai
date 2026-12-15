import { blankSheet, validateSheet, sheetCsv } from './product-utilities.mjs';

export const MAX_WORKBOOK_SHEETS = 8;
export function validateWorkbook(workbook) {
  if (workbook?.version === 1) return validateSheet(workbook);
  if (workbook?.version !== 2 || !Array.isArray(workbook.sheets) || workbook.sheets.length < 1 || workbook.sheets.length > MAX_WORKBOOK_SHEETS) throw new Error('Choose a workbook with one to eight sheets.');
  const names = new Set();
  for (const sheet of workbook.sheets) {
    validateSheet(sheet);
    const name = sheet.title.trim().toLowerCase();
    if (!name || sheet.title.length > 31 || /[\\/\[\]:*?]/.test(sheet.title) || /^'|'$/.test(sheet.title) || names.has(name)) throw new Error('Use distinct valid Excel sheet names of at most 31 characters.');
    names.add(name);
  }
  if (new TextEncoder().encode(JSON.stringify(workbook)).length > 262144) throw new Error('Workbook exceeds the 256 KiB limit.');
  return workbook;
}
export const workbookSheets = workbook => workbook.version === 1 ? [workbook] : workbook.sheets;
export const readWorkbook = project => validateWorkbook(project.spreadsheet ?? blankSheet());
export const workbookPatch = (_project, workbook) => ({ spreadsheet: validateWorkbook(workbook) });
export const compareWorkbook = workbook => workbookSheets(workbook).map(sheet => sheet.title + '\n' + sheetCsv(sheet)).join('\n');
export function replaceWorkbookSheet(workbook, index, sheet) {
  if (workbook.version === 1) return sheet;
  return { ...workbook, sheets: workbook.sheets.map((current, i) => i === index ? sheet : current) };
}
export function addWorkbookSheet(workbook) {
  const sheets = workbookSheets(workbook);
  let number = sheets.length + 1;
  while (sheets.some(s => s.title.toLowerCase() === 'sheet ' + number)) number++;
  // Normalize only the legacy name when promoting the workbook.
  const first = workbook.version === 1 ? { ...sheets[0], title: 'Sheet 1' } : sheets[0];
  return validateWorkbook({ version: 2, sheets: [first, ...sheets.slice(1), { ...blankSheet(), title: 'Sheet ' + number }] });
}
export function removeWorkbookSheet(workbook, index) {
  if (workbook.version !== 2 || workbook.sheets.length < 2 || !Number.isInteger(index) || index < 0 || index >= workbook.sheets.length) throw new Error('Keep at least one sheet.');
  return validateWorkbook({ ...workbook, sheets: workbook.sheets.filter((_, i) => i !== index) });
}

/** A sheet index is only an identity inside the exact workbook snapshot.
 * Use the same structural comparison as ProjectDocumentWorkspace's dirty check.
 */
export function savedWorkbookMatchesDraft(saved, draft) {
  return Boolean(saved && draft && JSON.stringify(saved) === JSON.stringify(draft));
}

export function requireSavedWorkbookExport(saved, draft, index) {
  if (!savedWorkbookMatchesDraft(saved, draft)) {
    throw new Error('Save your workbook changes before exporting.');
  }
  const workbook = validateWorkbook(saved);
  const sheets = workbookSheets(workbook);
  if (!Number.isInteger(index) || index < 0 || index >= sheets.length) {
    throw new Error('Choose a saved sheet before exporting.');
  }
  return { workbook, sheet: sheets[index], index };
}
