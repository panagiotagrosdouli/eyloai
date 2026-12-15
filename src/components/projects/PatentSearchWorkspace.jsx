import { useRef, useState } from 'react';
import { buildPatentSearchLog, restorePatentSearchLog, PATENT_SEARCH_SOURCES, PATENT_RECORD_FIELDS } from '@/lib/patent-search-log.mjs';

export default function PatentSearchWorkspace(){
  const initial={provider:'epo',searchDate:'',query:'',publicationNumber:'',notes:'',publicationDate:'',statusAsOf:'',...Object.fromEntries(PATENT_RECORD_FIELDS.map(field=>[field.key,'']))};
  const [draft,setDraft]=useState(initial);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [importing,setImporting]=useState(false);
  const importLock=useRef(false);
  const update=(field,value)=>{setDraft(previous=>({...previous,[field]:value}));setError('');setNotice('');};
  const download=event=>{
    event.preventDefault();if(importLock.current)return;setError('');setNotice('');
    try{
      const data=buildPatentSearchLog(draft);
      if(!window.confirm('Download this locally recorded patent search? It may contain sensitive research information.'))return;
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='eylo-patent-search-log.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      setNotice('Local export requested. No project save or external search was performed.');
    }catch(cause){setError(cause?.message||'Could not prepare search log.');}
  };
  const restore=async event=>{
    const file=event.target.files?.[0];event.target.value='';
    if(!file||importLock.current)return;
    importLock.current=true;setImporting(true);setError('');setNotice('');
    try{
      if(file.size<1||file.size>65536)throw new Error('Patent log must be at most 64 KiB.');
      const restored=restorePatentSearchLog(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
      if(!window.confirm('Replace the current unsaved draft with this local search log? Imported metadata remains unverified.'))return;
      setDraft(restored);setNotice('Local draft restored. Nothing was saved or sent to a provider.');
    }catch(cause){setError(cause?.message||'Could not restore search log. Current draft is unchanged.');}
    finally{importLock.current=false;setImporting(false);}
  };
  const input='mt-1 w-full min-h-10 rounded-lg border border-border bg-background px-3 py-2 text-sm';
  return <section className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="patent-workspace-title">
    <div><h3 id="patent-workspace-title" className="text-lg font-semibold">Patent discovery & prior-art log</h3><p className="mt-1 text-xs text-muted-foreground">Open an official patent search service separately and record your own search. EYLO does not retrieve patent results or determine novelty, patentability, legal status or freedom to operate.</p></div>
    <p className="text-xs text-muted-foreground">Do not disclose confidential invention details in a public search. No project data or search terms are automatically sent to these services. The draft stays in this component until exported or discarded.</p>
    <div className="grid gap-2 sm:grid-cols-3">{PATENT_SEARCH_SOURCES.map(source=><a key={source.id} href={source.url} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-border p-3 text-sm hover:bg-secondary"><strong className="text-primary">{source.label}</strong><span className="mt-1 block text-xs text-muted-foreground">{source.scope}</span></a>)}</div>
    <label className="block text-xs font-medium">Restore local search log (JSON, up to 64 KiB)<input type="file" accept=".json,application/json" disabled={importing} onChange={restore} className={input}/></label>
    <p className="text-xs text-muted-foreground">Restores only a draft in this browser. Check the original source again before relying on imported metadata.</p>
    <form className="space-y-3" onSubmit={download}><fieldset disabled={importing} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-medium">Source searched<select className={input} value={draft.provider} onChange={event=>update('provider',event.target.value)}>{PATENT_SEARCH_SOURCES.map(source=><option key={source.id} value={source.id}>{source.label}</option>)}</select></label><label className="block text-xs font-medium">Date of actual search<input className={input} type="date" required value={draft.searchDate} onChange={event=>update('searchDate',event.target.value)}/></label></div>
      <label className="block text-xs font-medium">Search expression used<textarea className={input} rows={2} maxLength={500} required value={draft.query} onChange={event=>update('query',event.target.value)}/></label>
      <label className="block text-xs font-medium">Publication number (optional, unverified)<input className={input} maxLength={80} value={draft.publicationNumber} onChange={event=>update('publicationNumber',event.target.value)}/></label>
      <fieldset className="space-y-3 rounded-lg border border-border p-3">
        <legend className="px-1 text-xs font-semibold">Optional patent record (user-transcribed, unverified)</legend>
        <p className="text-xs text-muted-foreground">Copy metadata from the selected official source for the publication number above. Leave unavailable fields blank. Public status is a dated observation, not a legal conclusion.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {PATENT_RECORD_FIELDS.map(field=><label key={field.key} className="block text-xs font-medium">{field.label}<input className={input} maxLength={field.max} value={draft[field.key]} onChange={event=>update(field.key,event.target.value)}/></label>)}
          <label className="block text-xs font-medium">Publication date<input className={input} type="date" max={draft.searchDate||undefined} value={draft.publicationDate} onChange={event=>update('publicationDate',event.target.value)}/></label>
          <label className="block text-xs font-medium">Public status observed on<input className={input} type="date" max={draft.searchDate||undefined} value={draft.statusAsOf} onChange={event=>update('statusAsOf',event.target.value)}/></label>
        </div>
      </fieldset>
      <label className="block text-xs font-medium">Recorded findings and limitations<textarea className={input} rows={3} maxLength={4000} value={draft.notes} onChange={event=>update('notes',event.target.value)}/></label>
      <div className="flex flex-wrap gap-2"><button type="submit" className="min-h-10 rounded-lg border border-border px-3 text-sm font-medium">Export search log JSON</button><button type="button" onClick={()=>{if(window.confirm('Discard this unsaved patent search log?')){setDraft(initial);setError('');setNotice('');}}} className="min-h-10 rounded-lg border border-border px-3 text-sm">Clear draft</button></div>
      </fieldset>
      {error&&<p role="alert" className="text-sm">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
    </form>
  </section>;
}
