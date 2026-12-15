import { useEffect, useRef, useState } from 'react';
import { buildDatasetSearchUrl, searchPublicDatasets } from '@/lib/dataset-discovery.mjs';

export default function DatasetDiscovery() {
  const [query,setQuery] = useState('');
  const [result,setResult] = useState(null);
  const [searched,setSearched] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const active = useRef(null);
  useEffect(() => () => { active.current?.abort(); active.current=null; }, []);
  const loadPage = async (submitted, page, freshSearch = false) => {
    if (active.current || !submitted.trim()) return;
    try { buildDatasetSearchUrl(submitted, page); } catch { setError('Enter a valid public search query and page.'); return; }
    const controller = new AbortController();
    active.current=controller; setBusy(true);setError('');
    if(freshSearch){setResult(null);setSearched(submitted.trim());}
    try {
      const data=await searchPublicDatasets(submitted,{page,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])});
      if(active.current===controller) setResult(data);
    } catch {
      if(active.current===controller) setError('Dataset metadata search failed. Retry or open the public DataCite query below.');
    } finally { if(active.current===controller){active.current=null;setBusy(false);} }
  };
  const search = event => {event.preventDefault();void loadPage(query,1,true);};
  const cancel=()=>{active.current?.abort();active.current=null;setBusy(false);setError('Search cancelled.');};
  return <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="dataset-discovery-title">
    <h2 id="dataset-discovery-title" className="text-lg font-semibold">Discover public datasets</h2>
    <p className="text-sm text-muted-foreground">Search the DataCite public DOI metadata index. Only the search text is sent directly to DataCite; never enter confidential information. No local CSV, account token or project record is sent. Search results do not guarantee dataset access, license or scientific quality.</p>
    <form onSubmit={search} className="flex flex-wrap items-end gap-2">
      <label className="min-w-[12rem] flex-1 text-sm">Public search query<input className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3" maxLength={200} required value={query} onChange={event=>setQuery(event.target.value)} placeholder="e.g. climate adaptation" /></label>
      <button type="submit" disabled={busy||!query.trim()} className="min-h-11 rounded-lg border border-border px-4 text-sm disabled:opacity-50">Search DataCite</button>
      {busy&&<button type="button" onClick={cancel} className="min-h-11 rounded-lg border border-border px-3 text-sm">Cancel</button>}
    </form>
    {busy&&<p role="status" className="text-sm">Searching public metadata…</p>}
    {error&&<p role="alert" className="text-sm">{error}</p>}
    {searched&&<a href={buildDatasetSearchUrl(searched,result?.page || 1)} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">Open submitted query at DataCite (raw metadata)</a>}
    {result&&<div className="space-y-2" role="status">
      <p className="text-sm">{result.items.length} records displayed for “{searched}” on page {result.page}. {result.total!==null?`DataCite reports ${result.total} matching records; this is not a verified count of unique datasets.`:'Total and further page coverage could not be verified.'} {result.partial?'Some invalid or ambiguous records were withheld.':''}</p>
      {result.items.length===0&&<p className="text-sm text-muted-foreground">No records displayed on this page; coverage is limited to this index.</p>}
      <p className="text-xs text-muted-foreground">Results may change or repeat across pages as the public index updates. Browse up to 100 pages; refine the query for more specific results.</p>
      {result.pageLimitReached&&<p className="text-sm text-muted-foreground">The interactive page limit was reached; refine the public query.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy||!result.hasPrevious} onClick={()=>void loadPage(searched,result.page-1)} className="min-h-11 rounded-lg border border-border px-3 text-sm disabled:opacity-50">Previous page</button>
        <button type="button" disabled={busy||!result.hasNext} onClick={()=>void loadPage(searched,result.page+1)} className="min-h-11 rounded-lg border border-border px-3 text-sm disabled:opacity-50">Next page</button>
      </div>
      {result.items.map(item=><article key={item.doi} className="space-y-1 rounded-lg border border-border p-3 break-words">
        <h3 className="font-medium">{item.title}</h3>
        <p className="text-xs text-muted-foreground">{item.creators.join('; ')||'Creators not recorded'} · {item.year||'Year not recorded'} · {item.publisher||'Publisher not recorded'}</p>
        <p className="text-xs">Rights metadata: {item.rights.join('; ')||'Not recorded; verify at source'}</p>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">DOI: {item.doi}</a>
      </article>)}
    </div>}
  </section>;
}
