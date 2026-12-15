import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { parseReferenceRis, parseBrowserReference, previewReferenceSearch } from '@/lib/reference-import.mjs';

export default function ReferenceImportPreview() {
  const [preview,setPreview]=useState(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const generation=useRef(0);
  useEffect(()=>()=>{generation.current+=1;},[]);
  const read=async event=>{
    const file=event.target.files?.[0];event.target.value='';
    if(!file)return;
    const active=++generation.current;setPreview(null);setError('');setLoading(true);
    try{
      if(file.size>256*1024)throw new Error('Choose a reference file of 256 KiB or less.');
      const contents=await file.text();
      const result=/\.json$/i.test(file.name)?parseBrowserReference(contents):parseReferenceRis(contents);
      if(generation.current===active)setPreview(result);
    }catch(cause){if(generation.current===active)setError(cause.message||'Reference preview failed.');}
    finally{if(generation.current===active)setLoading(false);}
  };
  return <section className="space-y-3 rounded-xl border border-border bg-card p-4" aria-labelledby="ris-import-title">
    <h3 id="ris-import-title" className="font-semibold">Preview references from Zotero, RIS or EYLO Browser</h3>
    <p className="text-xs text-muted-foreground">Open a RIS file from your reference manager or an eylo-reference.json file from EYLO Browser. Metadata stay in this browser until you explicitly open a public search. No references are saved or synchronized automatically. Imported records are unverified; links in the file are ignored.</p>
    <label className="block text-sm">Choose RIS or EYLO Browser JSON (up to 100 RIS records)<input type="file" accept=".ris,.json,application/json,application/x-research-info-systems,text/plain" onChange={read} disabled={loading} className="mt-1 block w-full text-sm" /></label>
    {loading&&<p role="status">Reading locally…</p>}{error&&<p role="alert" className="text-sm">{error}</p>}
    {preview&&<>
      <p className="text-sm">{preview.records.length} records previewed; {preview.skipped} RIS records without a title or supported DOI omitted. Public search sends the DOI or title to discovery providers; do not search confidential references.</p>
      <button type="button" onClick={()=>{generation.current+=1;setPreview(null);setError('');}} className="min-h-10 rounded-lg border border-border px-3 text-sm">Clear preview</button>
      <div className="max-h-96 space-y-2 overflow-auto">{preview.records.map((row,index)=>{const search=previewReferenceSearch(row);return <article key={index} className="space-y-1 rounded-lg border border-border p-3 break-words">
        <h4 className="text-sm font-medium">{row.title||'Title not recorded'}</h4>
        <p className="text-xs text-muted-foreground">{row.authors.join('; ')||'Authors not recorded'} · {row.year||'Year not recorded'}</p>
        {row.doi&&<p className="text-xs">DOI: {row.doi}{row.duplicateDoi?' · Duplicate DOI in file':''}</p>}
        {row.invalidDoi&&<p className="text-xs text-muted-foreground">An unsupported DOI was omitted; verify the identifier manually before citing.</p>}
        {search?<Link to={search.path} className="inline-flex min-h-10 items-center text-sm text-primary underline">Find public record in EYLO by {search.kind==='doi'?'DOI':'title'}</Link>:<p className="text-xs text-muted-foreground">No supported public search query. The full DOI remains visible for manual review.</p>}
      </article>;})}</div>
    </>}
  </section>;
}
