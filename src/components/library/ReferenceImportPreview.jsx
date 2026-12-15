import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { parseReferenceRis, importedReferenceSearchPath, importedReferenceSearchQuery } from '@/lib/reference-import.mjs';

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
      if(file.size>256*1024)throw new Error('Choose a RIS file of 256 KiB or less.');
      const result=parseReferenceRis(await file.text());
      if(generation.current===active)setPreview(result);
    }catch(cause){if(generation.current===active)setError(cause.message||'RIS preview failed.');}
    finally{if(generation.current===active)setLoading(false);}
  };
  return <section className="space-y-3 rounded-xl border border-border bg-card p-4" aria-labelledby="ris-import-title">
    <h3 id="ris-import-title" className="font-semibold">Preview references from Zotero or RIS</h3>
    <p className="text-xs text-muted-foreground">Export a RIS file from your reference manager and open it here. Metadata stay in this browser until you explicitly open a public search. No references are saved or synchronized automatically. Imported records are unverified; links in the file are ignored.</p>
    <label className="block text-sm">Choose RIS file (up to 100 records)<input type="file" accept=".ris,application/x-research-info-systems,text/plain" onChange={read} disabled={loading} className="mt-1 block w-full text-sm" /></label>
    {loading&&<p role="status">Reading locally…</p>}{error&&<p role="alert" className="text-sm">{error}</p>}
    {preview&&<>
      <p className="text-sm">{preview.records.length} records previewed; {preview.skipped} without a title omitted. Public search sends the DOI or title to discovery providers; do not search confidential references.</p>
      <button type="button" onClick={()=>{generation.current+=1;setPreview(null);setError('');}} className="min-h-10 rounded-lg border border-border px-3 text-sm">Clear preview</button>
      <div className="max-h-96 space-y-2 overflow-auto">{preview.records.map((row,index)=><article key={index} className="space-y-1 rounded-lg border border-border p-3 break-words">
        <h4 className="text-sm font-medium">{row.title}</h4>
        <p className="text-xs text-muted-foreground">{row.authors.join('; ')||'Authors not recorded'} · {row.year||'Year not recorded'}</p>
        {row.doi&&<p className="text-xs">DOI: {row.doi}{row.duplicateDoi?' · Duplicate DOI in file':''}</p>}
        <Link to={importedReferenceSearchPath(row)} className="inline-flex min-h-10 items-center text-sm text-primary underline">Find public record in EYLO by {importedReferenceSearchQuery(row).kind==='doi'?'DOI':'title'}</Link>
      </article>)}</div>
    </>}
  </section>;
}
