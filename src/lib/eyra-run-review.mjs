/** Classify displayed ledger records, not the actual outcome of external operations. */
export function summarizeAgentActionReceipts(actions) {
  if(!Array.isArray(actions)||actions.length>1000)throw new Error('Action receipts unavailable.');
  const counts={started:0,succeeded:0,failed:0,needs_review:0,unknown:0};
  const ids=new Set();
  for(const action of actions){
    if(typeof action?.id!=='string'||!action.id||ids.has(action.id))throw new Error('Action receipt identity is ambiguous.');
    ids.add(action.id);
    const status=['started','succeeded','failed','needs_review'].includes(action.status)?action.status:'unknown';
    counts[status]++;
  }
  return {...counts,total:actions.length,unresolved:counts.started+counts.needs_review+counts.unknown};
}

const LEDGER_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Check the identity contract of the authenticated ledger response before rendering it. */
export function hasUniqueLedgerIdentities(rows, limit) {
  if (!Array.isArray(rows) || rows.length > limit) return false;
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)
      || typeof row.id !== 'string' || !LEDGER_UUID.test(row.id)) return false;
    const id = row.id.toLowerCase();
    if (seen.has(id)) return false;
    seen.add(id);
  }
  return true;
}
