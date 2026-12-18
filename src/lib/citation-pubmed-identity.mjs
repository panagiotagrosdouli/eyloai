// Exact non-DOI identifiers only; never infer PubMed identity from a bare saved row ID.
const PMID = /^[1-9]\d{0,11}$/;
const PMCID = /^PMC[1-9]\d{0,11}$/i;

export function recordedPubmedTarget(paper) {
  const value = paper?.url;
  if (typeof value !== 'string' || value.length > 2000) return null;
  // Accept canonical record links only. Query parameters, credentials,
  // non-default ports, encoded paths and unrelated hosts are not identifiers.
  const pmid = /^https?:\/\/(?:pubmed\.ncbi\.nlm\.nih\.gov\/|(?:www\.)?europepmc\.org\/articles?\/MED\/)([1-9]\d{0,11})\/?$/i.exec(value);
  if (pmid && pmid[0] === value) return { kind: 'PMID', id: pmid[1] };
  const pmcid = /^https?:\/\/(?:pmc\.ncbi\.nlm\.nih\.gov\/articles\/|(?:www\.)?europepmc\.org\/articles?\/PMC\/)(PMC[1-9]\d{0,11})\/?$/i.exec(value);
  if (pmcid && pmcid[0] === value) return { kind: 'PMCID', id: pmcid[1].toUpperCase() };
  return null;
}

// Official Europe PMC fields, restricted to these two exact shapes.
// No arbitrary provider operators are passed through.
export function pubmedExactQuery(target) {
  if (typeof target?.id !== 'string') return '';
  if (target.kind === 'PMID' && PMID.test(target.id) && target.id === target.id.trim()) return 'EXT_ID:' + target.id + ' AND SRC:MED';
  if (target.kind === 'PMCID' && PMCID.test(target.id) && target.id === target.id.trim()) return 'PMCID:' + target.id.toUpperCase();
  return '';
}

export function exactEuropePmcQuery(value) {
  if (typeof value !== 'string' || value !== value.trim()) return '';
  const pmid = /^EXT_ID:([1-9]\d{0,11}) AND SRC:MED$/.exec(value);
  if (pmid) return pubmedExactQuery({ kind: 'PMID', id: pmid[1] });
  const pmcid = /^PMCID:(PMC[1-9]\d{0,11})$/.exec(value);
  return pmcid ? pubmedExactQuery({ kind: 'PMCID', id: pmcid[1] }) : '';
}

// A single search hit and exact returned identity are required.
export function exactEuropePmcRecord(payload, target) {
  if (!pubmedExactQuery(target)) return null;
  const records = payload?.resultList?.result;
  if (!Array.isArray(records) || payload.hitCount !== 1 || records.length !== 1) return null;
  const row = records[0];
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  if (target.kind === 'PMID') {
    return row.source === 'MED' && row.id === target.id &&
      (row.pmid === undefined || row.pmid === target.id) ? row : null;
  }
  if (target.kind === 'PMCID') {
    if (row.pmcid !== target.id || !['MED', 'PMC'].includes(row.source)) return null;
    if (row.source === 'PMC' && row.id !== target.id && row.id !== target.id.slice(3)) return null;
    return row;
  }
  return null;
}
