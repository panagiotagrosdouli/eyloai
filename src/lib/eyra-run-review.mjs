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
