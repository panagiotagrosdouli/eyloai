import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { verifyAgentWriteReceipt } from '@/lib/eyra-agent-write-receipt.mjs';
import { getUsableSession } from '@/lib/supabaseClient';
import { suggestAgentTasks, buildAgentTask, buildAgentWorkflow, buildAgentMilestone } from '@/lib/eyra-agent-tasks.mjs';

export default function EyraAgentTaskDraft({ answer, kind, query, ownerId, operationLock }) {
  const [rows, setRows] = useState(() => suggestAgentTasks(answer).map(title => ({title, priority:'normal', due_date:'', status:'draft', milestoneState:''})));
  const [busy, setBusy] = useState(false);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [projectState, setProjectState] = useState('loading');
  const [workflowTitle, setWorkflowTitle] = useState('EYRA '+kind+' action plan');
  const [workflowState, setWorkflowState] = useState('idle');
  const [error, setError] = useState('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let cancelled = false;
    void base44.entities.Project.list('-updated_date',1000,ownerId).then(items=>{ if (!cancelled) { setProjects(items); setProjectState('ready'); } }).catch(()=>{ if (!cancelled) setProjectState('failed'); });
    return ()=>{ cancelled=true; };
  },[ownerId]);
  const uncertain = workflowState === 'uncertain' || rows.some(row=>row.status === 'uncertain' || row.milestoneState === 'uncertain');
  const patch = (index, value) => setRows(current => current.map((row,i) => i === index ? {...row,...value} : row));
  const save = async index => {
    if (uncertain || operationLock.current || rows[index]?.status !== 'draft') return;
    let payload;
    try { payload = buildAgentTask({...rows[index],kind,query}); }
    catch (failure) { setError(failure.message); return; }
    if (!window.confirm('Create this reviewed task in your private Life workspace?')) return;
    operationLock.current = true;
    setBusy(true); setError(''); patch(index,{status:'saving'});
    try {
      await getUsableSession({required:true,validate:true,expectedUserId:ownerId});
      if (!alive.current) return;
      if (projectId) {
        const project = await base44.entities.Project.get(projectId,ownerId);
        if (project?.id !== projectId || project.user_id !== ownerId) throw new Error('Project unavailable');
        payload = {...payload,project_id:project.id,project_title:project.title || ''};
      }
      if (!alive.current) return;
      const saved = await base44.entities.LifeTask.create(payload,ownerId);
      await getUsableSession({required:true,validate:true,expectedUserId:ownerId});
      verifyAgentWriteReceipt(saved,ownerId,payload);
      if (alive.current) patch(index,{status:'saved'});
    } catch { if (alive.current) patch(index,{status:'uncertain'}); }
    finally { operationLock.current = false; if (alive.current) setBusy(false); }
  };
  const saveMilestone = async index => {
    const row = rows[index];
    if (uncertain || operationLock.current || row?.status !== 'draft' || row.milestoneState) return;
    try { buildAgentMilestone({...row,kind,query}); }
    catch (failure) { setError(failure.message); return; }
    if (!window.confirm('Create an all-day Calendar milestone on '+row.due_date+'? This is separate from task creation.')) return;
    operationLock.current=true; setBusy(true); setError(''); patch(index,{milestoneState:'saving'});
    try {
      await getUsableSession({required:true,validate:true,expectedUserId:ownerId});
      if (!alive.current) return;
      const project=projectId ? await base44.entities.Project.get(projectId,ownerId) : null;
      if (projectId && (project?.id !== projectId || project.user_id !== ownerId)) throw new Error('Project unavailable');
      const payload=buildAgentMilestone({...row,kind,query},project);
      if (!alive.current) return;
      const saved=await base44.entities.CalendarEvent.create(payload,ownerId);
      await getUsableSession({required:true,validate:true,expectedUserId:ownerId});
      verifyAgentWriteReceipt(saved,ownerId,payload);
      if (alive.current) patch(index,{milestoneState:'saved'});
    } catch { if (alive.current) patch(index,{milestoneState:'uncertain'}); }
    finally { operationLock.current=false; if (alive.current) setBusy(false); }
  };
  const saveWorkflow = async () => {
    if (uncertain || !projectId || operationLock.current || workflowState !== 'idle') return;
    const titles = rows.filter(row=>row.status === 'draft').map(row=>row.title.trim());
    if (!titles.length || titles.some(title=>!title)) { setError('Complete the unsaved task titles first.'); return; }
    if (!window.confirm('Save these unsaved task titles as a manual workflow in the selected project? This does not create tasks.')) return;
    operationLock.current=true; setBusy(true); setError(''); setWorkflowState('saving');
    try {
      await getUsableSession({required:true,validate:true,expectedUserId:ownerId});
      const project=await base44.entities.Project.get(projectId,ownerId);
      if (!alive.current) return;
      if (project?.id !== projectId || project.user_id !== ownerId || !project.updated_date) throw new Error('Project unavailable');
      const write=buildAgentWorkflow(project,titles,workflowTitle,crypto.randomUUID());
      const saved=await base44.entities.Project.updateIfUnchanged(projectId,write,project.updated_date,ownerId);
      await getUsableSession({required:true,validate:true,expectedUserId:ownerId});
      verifyAgentWriteReceipt(saved,ownerId,write,projectId);
      if (alive.current) setWorkflowState('saved');
    } catch (failure) {
      if (alive.current) {
        setWorkflowState('uncertain');
        setError(failure?.code === 'ENTITY_CONFLICT' ? 'Project changed. Open Workflow Builder to review before saving again.' : 'Workflow save not confirmed. Check Workflow Builder before retrying.');
      }
    } finally { operationLock.current=false; if (alive.current) setBusy(false); }
  };
  return <section aria-label="Review agent tasks" className="my-4 space-y-3 rounded-xl border border-border p-3">
    <h3 className="font-semibold">Turn report into Life tasks</h3>
    <p className="text-xs text-muted-foreground">Review extracted suggestions or add your own. No task is created until you confirm it individually. Dates are optional and are never inferred from AI text.</p>
    {error && <p role="alert">{error}</p>}
    {uncertain && <p role="alert">An action was not confirmed. Further writes from this report are paused. Check the destination workspace before starting a new report.</p>}
    <label className="block text-xs">Link tasks to project (optional)<select className="w-full rounded border border-border bg-background p-2" value={projectId} disabled={uncertain || busy || projectState !== 'ready'} onChange={e=>{setProjectId(e.target.value); setWorkflowState('idle');}}><option value="">No project</option>{projects.map(project=><option key={project.id} value={project.id}>{project.title || 'Untitled project'}</option>)}</select></label>
    {projectState === 'failed' && <p role="status">Projects could not be loaded. Unlinked tasks remain available.</p>}
    {projectState === 'ready' && projects.length >= 1000 && <p>Showing at most 1,000 recent projects.</p>}
    {rows.map((row,i) => <div key={i} className="space-y-2 rounded-lg border border-border p-3">
      <label className="block text-xs">Task {i+1}<input className="w-full rounded border border-border bg-background p-2" value={row.title} maxLength={160} disabled={uncertain || busy || row.status !== 'draft' || Boolean(row.milestoneState)} onChange={e=>patch(i,{title:e.target.value})}/></label>
      <label className="block text-xs">Priority<select className="w-full rounded border border-border bg-background p-2" value={row.priority} disabled={uncertain || busy || row.status !== 'draft'} onChange={e=>patch(i,{priority:e.target.value})}>{['low','normal','high','urgent'].map(p=><option key={p}>{p}</option>)}</select></label>
      <label className="block text-xs">Due date<input type="date" className="w-full rounded border border-border bg-background p-2" value={row.due_date} disabled={uncertain || busy || row.status !== 'draft'} onChange={e=>patch(i,{due_date:e.target.value})}/></label>
      <button type="button" className="min-h-11 rounded border border-border px-3 text-xs" disabled={uncertain || busy || row.status !== 'draft' || !row.title.trim()} onClick={()=>void save(i)}>Create task</button>
      <button type="button" className="min-h-11 rounded border border-border px-3 text-xs" disabled={uncertain || busy || row.status !== 'draft' || Boolean(row.milestoneState) || !row.title.trim() || !row.due_date} onClick={()=>void saveMilestone(i)}>Create Calendar milestone</button>
      {row.milestoneState === 'saved' && <p role="status">Calendar milestone saved. The task can be created separately.</p>}
      {row.milestoneState === 'uncertain' && <p role="alert">Calendar save not confirmed. Check Calendar before creating another copy.</p>}
      {row.status === 'saved' && <p role="status">Saved to Life.</p>}
      {row.status === 'uncertain' && <p role="alert">Save not confirmed. Check Life before creating another copy.</p>}
    </div>)}
    <button type="button" className="min-h-11 rounded border border-border px-3 text-xs" disabled={uncertain || busy || rows.length >= 8} onClick={()=>setRows(current=>[...current,{title:'',priority:'normal',due_date:'',status:'draft',milestoneState:''}])}>Add task draft</button>
    {projectId && <div className="space-y-2 border-t border-border pt-3"><label className="block text-xs">Manual workflow title<input className="w-full rounded border border-border bg-background p-2" maxLength={160} value={workflowTitle} disabled={uncertain || busy || workflowState !== 'idle'} onChange={e=>setWorkflowTitle(e.target.value)}/></label><button type="button" className="min-h-11 rounded border border-border px-3 text-xs" disabled={uncertain || busy || workflowState !== 'idle' || !workflowTitle.trim() || !rows.some(row=>row.status==='draft')} onClick={()=>void saveWorkflow()}>Save unsaved titles to Workflow Builder</button><p className="text-xs">Saves titles only, not priorities or dates. Run manually from the project.</p>{workflowState === 'saved' && <p role="status">Manual workflow saved.</p>}</div>}
  </section>;
}
