import { buildResearchNotebook } from '@/lib/research-notebook.mjs';
import { useState } from 'react';

export default function ResearchNotebookExport({sha256,byteLength,rowCount,columnCount}) {
  const [approval,setApproval]=useState(null);
  const [error,setError]=useState('');
  const key=JSON.stringify([sha256,byteLength,rowCount,columnCount]);
  const confirmed=approval===key;
  const download=()=>{
    if(!confirmed)return;
    try{
      const data=buildResearchNotebook({sha256,byteLength,rowCount,columnCount});
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/x-ipynb+json'}));
      const link=document.createElement('a');link.href=url;link.download='eylo-reproducibility.ipynb';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setError('');
    }catch{setError('Notebook export could not be prepared.');}
  };
  return <section className="mt-4 space-y-2 rounded-lg border border-border p-3" aria-labelledby="research-notebook-title">
    <h3 id="research-notebook-title" className="text-sm font-semibold">Local Python notebook</h3>
    <p className="text-xs text-muted-foreground">Export a Jupyter starter for file identity checks and independent single-column and paired descriptive statistics. No raw rows, filename or column names are embedded. The notebook runs only in your own environment, not in EYLO.</p>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event=>setApproval(event.target.checked?key:null)}/> Include the SHA-256 fingerprint and dimensions. These may identify private data.</label>
    <button type="button" disabled={!confirmed||!sha256} onClick={download} className="min-h-10 rounded-lg border border-border px-3 text-sm disabled:opacity-50">Export Jupyter notebook (.ipynb)</button>
    {error&&<p role="alert" className="text-xs">{error}</p>}
  </section>;
}
