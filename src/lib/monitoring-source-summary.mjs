/** Preserve actual provider availability instead of interpreting failed retrieval as zero results. */
export function summarizeScholarlyWatchlist(settled) {
  if (!Array.isArray(settled) || settled.length !== 3) throw new Error('Invalid source responses.');
  const [literature, authors, institutions] = settled;
  let failedSources = 0, available = 0;
  let papers = [];
  if (literature?.status === 'fulfilled') {
    const value = literature.value;
    if (!Array.isArray(value?.papers) || !Array.isArray(value?.source_status) || !value.source_status.length
      || value.source_status.some(row => typeof row?.id !== 'string' || !row.id.trim()
        || row.id !== row.id.trim() || !['available','unavailable'].includes(row.status))
      || new Set(value.source_status.map(row=>row.id)).size !== value.source_status.length) {
      failedSources++;
    } else {
      available += value.source_status.filter(row=>row.status==='available').length;
      failedSources += value.source_status.filter(row=>row.status==='unavailable').length;
      if (value.source_status.some(row=>row.status==='available')) papers=value.papers;
    }
  } else failedSources++;
  const read = result => {
    if(result?.status==='fulfilled' && Array.isArray(result.value)){available++;return result.value;}
    failedSources++;return [];
  };
  const researchers=read(authors), organizations=read(institutions);
  if(!available)throw new Error('No research source answered successfully.');
  return {papers,researchers,institutions:organizations,failedSources};
}

export function summarizeFundingWatchlist(result) {
  if(!Array.isArray(result?.items)||typeof result.partial_results!=='boolean'||typeof result.source!=='string'||!result.source.trim())throw new Error('Funding source coverage was not confirmed.');
  // A partial response may contain either failed providers or invalid records; not an exact provider count.
  return {items:result.items,failedSources:result.partial_results?1:0};
}

export function watchlistCheckPatch(failedSources, resultCount, checkedAt) {
  if(!Number.isSafeInteger(failedSources)||failedSources<0||!Number.isSafeInteger(resultCount)||resultCount<0||typeof checkedAt!=='string'||!Number.isFinite(Date.parse(checkedAt)))throw new Error('Invalid watchlist receipt.');
  return {lastCheckStatus:failedSources?'partial':'success',lastCheckAttemptAt:checkedAt,lastResultCount:resultCount,...(failedSources?{}:{lastCheckedAt:checkedAt})};
}
