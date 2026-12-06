import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { getUsableSession } from '@/lib/supabaseClient';
import { suggestAgentTasks, buildAgentTask } from '@/lib/eyra-agent-tasks.mjs';

export default function EyraAgentTaskDraft({ answer, kind, query, ownerId, operationLock }) {
  const [rows, setRows] = useState(() => suggestAgentTasks(answer).map(title => ({title, priority:'normal', due_date:'', status:'draft'})));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const patch = (index, value) => setRows(current => current.map((row,i) => i === index ? {...row,...value} : row));
  const save = async index => {
    if (operationLock.current || rows[index]?.status !== 'draft') return;
    let payload;
    try { payload = buildAgentTask({...rows[index],kind,query}); }
    catch (failure) { setError(failure.message); return; }
    if (!window.confirm('Create this reviewed task in your private Life workspace?')) return;
    operationLock.current = true;
    setBusy(true); setError(''); patch(index,{status:'saving'});
    try {
      await getUsableSession({required:true,validate:true,expectedUserId:ownerId});
      if (!alive.current) return;
      const saved = await base44.entities.LifeTask.create(payload,ownerId);
      await getUsableSession({required:true,validate:true,expectedUserId:ownerId});
      if (!saved?.id) throw new Error('Missing receipt');
      if (alive.current) patch(index,{status:'saved'});
    } catch { if (alive.current) patch(index,{status:'uncertain'}); }
    finally { operationLock.current = false; if (alive.current) setBusy(false); }
  };
  return <section aria-label="Review agent tasks" className="my-4 space-y-3 rounded-xl border border-border p-3">
    <h3 className="font-semibold">Turn report into Life tasks</h3>
    <p className="text-xs text-muted-foreground">Review extracted suggestions or add your own. No task is created until you confirm it individually. Dates are optional and are never inferred from AI text.</p>
    {error && <p role="alert">{error}</p>}
    {rows.map((row,i) => <div key={i} className="space-y-2 rounded-lg border border-border p-3">
      <label className="block text-xs">Task {i+1}<input className="w-full rounded border border-border bg-background p-2" value={row.title} maxLength={160} disabled={busy || row.status !== 'draft'} onChange={e=>patch(i,{title:e.target.value})}/></label>
      <label className="block text-xs">Priority<select className="w-full rounded border border-border bg-background p-2" value={row.priority} disabled={busy || row.status !== 'draft'} onChange={e=>patch(i,{priority:e.target.value})}>{['low','normal','high','urgent'].map(p=><option key={p}>{p}</option>)}</select></label>
      <label className="block text-xs">Due date<input type="date" className="w-full rounded border border-border bg-background p-2" value={row.due_date} disabled={busy || row.status !== 'draft'} onChange={e=>patch(i,{due_date:e.target.value})}/></label>
      <button type="button" className="min-h-11 rounded border border-border px-3 text-xs" disabled={busy || row.status !== 'draft' || !row.title.trim()} onClick={()=>void save(i)}>Create task</button>
      {row.status === 'saved' && <p role="status">Saved to Life.</p>}
      {row.status === 'uncertain' && <p role="alert">Save not confirmed. Check Life before creating another copy.</p>}
    </div>)}
    <button type="button" className="min-h-11 rounded border border-border px-3 text-xs" disabled={busy || rows.length >= 8} onClick={()=>setRows(current=>[...current,{title:'',priority:'normal',due_date:'',status:'draft'}])}>Add task draft</button>
  </section>;
}
