import { useState } from 'react';
import { buildPortableNotes } from '@/lib/notes-portable-export.mjs';

export default function PortableNotesExport({notes,owner,disabled=false}) {
  const [notice,setNotice]=useState('');
  const download=()=>{
    if(disabled||!notes.length||!owner)return;
    setNotice('');
    if(!window.confirm('Download '+notes.length+' visible saved notes, including their full private text and tags? This file is not encrypted. Review before sharing.'))return;
    try{
      const payload=buildPortableNotes(notes,owner);
      const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='eylo-notes-snapshot.json';document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setNotice('Local download requested. No notes changed.');
    }catch(cause){setNotice(cause?.message||'Notes export unavailable.');}
  };
  return <section className="mb-3 space-y-2 border-b border-border px-2 pb-3" aria-label="Export visible notes">
    <button type="button" disabled={disabled||!owner||!notes.length} onClick={download} className="min-h-10 rounded-lg border border-border px-3 text-xs font-medium disabled:opacity-50">Export visible saved notes (.json)</button>
    <p className="text-[11px] text-muted-foreground">Includes full text, titles, tags, versions and update dates for {notes.length} visible saved notes. No project or account IDs, version history or unsaved edits. Not encrypted; not a full backup or automatic import.</p>
    {notice&&<p role="status" className="text-xs">{notice}</p>}
  </section>;
}
