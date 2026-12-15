import { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { reviewSynthesisReadiness, buildReadinessPrioritization, validateReadinessPriority } from '@/lib/review-synthesis-readiness.mjs';

export default function ReviewSynthesisReadiness({protocol,papers,userId}) {
  const readiness=reviewSynthesisReadiness(protocol,papers);
  const key=readiness.available?JSON.stringify([readiness.counts,readiness.tasks]):'unavailable';
  const [priority,setPriority]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const request=useRef(null);
  const currentKey=useRef(key); currentKey.current=key;
  useEffect(()=>()=>{request.current?.abort();request.current=null;},[]);
  const prioritize=async()=>{
    if(!readiness.available||!readiness.tasks.length||!userId||request.current)return;
    const controller=new AbortController();request.current=controller;setBusy(true);setError('');setPriority(null);
    try{
      const answer=await base44.integrations.Core.InvokeLLM({...buildReadinessPrioritization(readiness),signal:controller.signal,expected_user_id:userId});
      const tasks=validateReadinessPriority(readiness,answer);
      if(!controller.signal.aborted&&currentKey.current===key)setPriority({key,tasks});
    }catch(cause){if(!controller.signal.aborted&&currentKey.current===key)setError('EYRA could not prioritize these tasks. The checklist remains available.');}
    finally{if(request.current===controller){request.current=null;if(!controller.signal.aborted)setBusy(false);}}
  };
  const ai=priority?.key===key;
  return <section className="mb-6 rounded-xl border border-border bg-card p-5" aria-labelledby="review-synthesis-readiness">
    <h2 id="review-synthesis-readiness" className="text-base font-semibold">Synthesis preparation with EYRA</h2>
    <p className="mt-1 text-xs text-muted-foreground">A checklist from the saved review protocol. Not a scientific readiness score.</p>
    {!readiness.available?<p role="status" className="mt-3 text-sm text-muted-foreground">{readiness.reason}</p>:<>
      <p className="mt-3 text-sm">{readiness.counts.fullTextIncluded} full-text-included publications · {readiness.counts.appraisedPublications} appraised · {readiness.counts.extractedPublications} with complete extraction · {readiness.counts.resultRecords} result records</p>
      <p className="mt-2 text-sm text-muted-foreground">{readiness.counts.loadedWithoutScreening} loaded library publications without a screening record for this review. These are not automatically candidates or pending eligibility decisions.</p>
      {readiness.tasks.length?<><ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">{(ai?priority.tasks:readiness.tasks).map(task=><li key={task.id}>{task.label}</li>)}</ol>
      <button type="button" disabled={busy||!userId} onClick={prioritize} className="mt-3 min-h-11 rounded-lg border border-border px-3 text-sm font-medium disabled:opacity-50">{busy?'Prioritizing…':'Ask EYRA to prioritize checklist'}</button>
      {ai&&<p role="status" className="mt-2 text-xs text-muted-foreground">EYRA suggested an order for the same checklist. No task has been completed or dispatched.</p>}
      <p className="mt-2 text-xs text-muted-foreground">This explicit request shares only documentation counts and predefined task labels with EYRA, not paper text, identifiers, notes or findings.</p></>:<p className="mt-2 text-sm text-muted-foreground">No included publications are recorded. Review retrieval and eligibility before synthesis.</p>}
      <p className="mt-3 text-xs text-muted-foreground">{readiness.limitation}</p>
      {error&&<p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </>}
  </section>;
}
