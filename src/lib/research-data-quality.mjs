/**
 * Deterministic, browser-only descriptive quality audit.
 * It does not impute missing data, assume missingness is random, or diagnose
 * duplicate participants from identical CSV rows.
 */
export function auditResearchDataQuality(dataset) {
  const headers = dataset?.headers;
  const rows = dataset?.rows;
  // The CSV parser emits dense, rectangular arrays of strings. Structural
  // defects are not missing observations and must not enter audit counts.
  if (!Array.isArray(headers) || !headers.length || !Array.isArray(rows)
    || Array.from(headers).some(header => typeof header !== 'string' || !header.trim())
    || Array.from(rows).some(row => !Array.isArray(row) || row.length !== headers.length
      || Array.from(row).some(cell => typeof cell !== 'string'))) {
    throw new Error('Invalid quality audit dataset: expected rectangular CSV text cells.');
  }
  const totalRows = rows.length;
  const isPresent = cell => cell.trim().length > 0;
  const columnAudit = headers.map((column, index) => {
    const values = rows.map(row => row[index].trim());
    const nonempty = values.filter(isPresent);
    const missing = totalRows - nonempty.length;
    const distinct = new Set(nonempty).size;
    return {
      column,
      present: nonempty.length,
      missing,
      missingPercent: totalRows ? Math.round((missing / totalRows) * 10000) / 100 : 0,
      constantAmongPresent: nonempty.length > 1 && distinct === 1,
      allMissing: missing === totalRows && totalRows > 0,
    };
  });
  let completeRows = 0;
  let entirelyMissingRows = 0;
  const observed = new Set();
  let identicalAdditionalRows = 0;
  for (const row of rows) {
    const count = headers.reduce((sum, _, i) => sum + Number(isPresent(row[i])), 0);
    if (count === headers.length) completeRows += 1;
    if (count === 0) entirelyMissingRows += 1;
    const key = JSON.stringify(headers.map((_, i) => row[i]));
    if (observed.has(key)) identicalAdditionalRows += 1;
    else observed.add(key);
  }
  const notes = [];
  if (columnAudit.some(column => column.allMissing)) notes.push('One or more columns contain no observed values.');
  if (columnAudit.some(column => column.constantAmongPresent)) notes.push('One or more columns have only one observed value among nonblank cells.');
  if (identicalAdditionalRows) notes.push('Identical rows may be legitimate repeated observations; inspect before deduplicating.');
  if (totalRows - completeRows) notes.push('Missingness mechanisms (MCAR/MAR/MNAR) cannot be determined from this summary.');
  return {
    totalRows, columnCount: headers.length, completeRows,
    incompleteRows: totalRows - completeRows,
    entirelyMissingRows, identicalAdditionalRows,
    columns: columnAudit, notes,
    disclaimer: 'Descriptive audit only. No data were changed, inferred, imputed, transmitted, or used to test a scientific hypothesis.',
  };
}

/**
 * Export a limited descriptive audit. Keep dimensions (including total rows)
 * explicit, but mask both sides of a count/complement pair if either is small.
 * This is not a formal disclosure-control system: linked reports and other
 * statistics may permit reconstruction. Local inspection remains exact.
 */
export function prepareQualityAuditExport(audit, minimumCellSize) {
  if (!Number.isSafeInteger(minimumCellSize) || minimumCellSize < 1 || minimumCellSize > 10000) throw new Error('Invalid quality export cell size.');
  const total = audit?.totalRows;
  if (!Number.isSafeInteger(total) || total < 0 || !Array.isArray(audit.columns)
    || !Number.isSafeInteger(audit.columnCount) || audit.columnCount < 1 || audit.columnCount !== audit.columns.length
    || !Array.isArray(audit.notes) || Array.from(audit.notes).some(note => typeof note !== 'string')) throw new Error('Invalid quality audit.');
  const small = value => value > 0 && value < minimumCellSize;
  const mask = value => {
    if (!Number.isSafeInteger(value) || value < 0 || value > total) throw new Error('Invalid quality count.');
    return (small(value) || small(total - value)) ? null : value;
  };
  const columns = Array.from(audit.columns, column => {
    if (!column || typeof column !== 'object' || Array.isArray(column)
      || typeof column.column !== 'string' || !column.column.trim()
      || typeof column.constantAmongPresent !== 'boolean' || typeof column.allMissing !== 'boolean') throw new Error('Invalid quality column.');
    const present = mask(column.present);
    const missing = mask(column.missing);
    if (column.present + column.missing !== total
      || column.present < audit.completeRows || column.missing < audit.entirelyMissingRows
      || column.allMissing !== (column.missing === total && total > 0)
      || (column.constantAmongPresent && column.present < 2)) throw new Error('Inconsistent quality column counts.');
    return {
      column: column.column,
      present, missing,
      missingPercent: missing === null ? null : total ? Math.round((column.missing / total) * 10000) / 100 : 0,
      // Flags and free-text notes may disclose information outside count masking.
      constantAmongPresent: minimumCellSize === 1 ? column.constantAmongPresent : null,
      allMissing: minimumCellSize === 1 ? column.allMissing : null,
    };
  });
  if (audit.completeRows + audit.incompleteRows !== total
    || audit.entirelyMissingRows > audit.incompleteRows
    || audit.identicalAdditionalRows > Math.max(0, total - 1)) throw new Error('Inconsistent quality row counts.');
  return {
    totalRows: total, columnCount: audit.columnCount,
    completeRows: mask(audit.completeRows), incompleteRows: mask(audit.incompleteRows),
    entirelyMissingRows: mask(audit.entirelyMissingRows),
    identicalAdditionalRows: mask(audit.identicalAdditionalRows),
    columns, notes: minimumCellSize === 1 ? [...audit.notes] : [],
    disclaimer: 'Descriptive local audit. Null counts are suppressed, not zero. File dimensions and column names remain visible. This limited masking does not guarantee anonymity or prevent inference from other reports.',
  };
}
