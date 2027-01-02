import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { getUsableSession } from '@/lib/supabaseClient';
import { createPitchDeckPptx } from '@/lib/pitch-deck-pptx.mjs';
import { base44 } from '@/api/base44Client';
import { searchAllPapersWithStatus } from '@/lib/eyra-api';
import { searchFundingOpportunities } from '@/lib/funding-api';
import { safeResearchSourceUrl } from '@/lib/research-source-url.mjs';
import { Rocket, Loader2, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { buildResearchToProductContext, buildStartupHypothesisPrompt, assertProductProjectSnapshot, createProductPlanArtifact, validateProductPlanText, normalizeProductPublicQuery, verifyProductPlanReceipt, buildProductPlanSlides, buildProductPlanRecoveryText } from '@/lib/research-to-product-context.mjs';

export default function StartupBuilder({ project, editable, onSaved }) {
  const { user } = useAuth();
  const owner = user?.id || null;
  const scope = `${owner || ""}:${project?.id || ""}`;
  return <StartupWorkspace key={scope} project={project} editable={editable} owner={owner} onSaved={onSaved} />;
}

function StartupWorkspace({ project, editable, owner, onSaved }) {
  const [plan, setPlan] = useState(project?.startup_plan?.plan || null);
  const [artifact, setArtifact] = useState(project?.startup_plan || null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const operation = useRef(null);
  const controllerRef = useRef(null);
  const [publicQuery,setPublicQuery] = useState('');
  const [savePaused,setSavePaused] = useState(false);
  const [baseVersion,setBaseVersion] = useState(project.updated_date);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [buildError, setBuildError] = useState('');
  const [contextSelection, setContextSelection] = useState({ experiments: false, journal: false, decisions: false, publications: false });
  const generation = useRef(0);

  useEffect(() => () => { generation.current += 1; controllerRef.current?.abort(); controllerRef.current = null; operation.current = null; }, []);
  const buildStartup = async () => {
    if (!owner || operation.current || savePaused || project.updated_date !== baseVersion) return;
    if (!window.confirm((plan ? "Replace the current hypothesis and any unsaved edits? " : "") + "Send the project title, goal, description and checked saved research records to EYRA? Only your separate public query goes to scholarly and funding indexes.")) return;
    const requestId = ++generation.current;
    operation.current = requestId;
    const controller = new AbortController(); controllerRef.current = controller;
    setLoading(true); setBuildError(""); setNotice("");
    try {
      assertProductProjectSnapshot(project, owner);
      const selected = buildResearchToProductContext(project, contextSelection);
      const session = await getUsableSession({ required: true, validate: true, expectedUserId: owner });
      if (session.user.id !== owner || controller.signal.aborted || requestId !== generation.current) return;
      const latest = await base44.entities.Project.get(project.id, owner);
      assertProductProjectSnapshot(latest, owner, project.updated_date);
      if (controller.signal.aborted || requestId !== generation.current) return;
      const intake = { ...project, title: editable?.title ?? project.title, goal: editable?.goal ?? project.goal, description: editable?.description ?? project.description };
      const searchQuery = normalizeProductPublicQuery(publicQuery);
      const [paperResult, fundingResponse] = searchQuery ? await Promise.allSettled([
        searchAllPapersWithStatus(searchQuery,{limit:8,signal:controller.signal}),
        searchFundingOpportunities(searchQuery,5,{signal:controller.signal},owner),
      ]) : [{status:'fulfilled',value:{papers:[],source_status:[]}}, {status:'fulfilled',value:{items:[]}}];
      if (controller.signal.aborted || requestId !== generation.current) return;
      const papers = paperResult.status === 'fulfilled' ? paperResult.value.papers : [];
      const fundingResult = fundingResponse.status === 'fulfilled' ? fundingResponse.value : {items:[]};
      const retrievalStatus = !searchQuery ? {public_search:'not_requested'} : {
        scholarly: paperResult.status === 'fulfilled' ? paperResult.value.source_status : 'unavailable',
        funding: fundingResponse.status === 'fulfilled' && !fundingResult.error ? 'responded' : 'unavailable',
      };
      if (requestId !== generation.current) return;
      await getUsableSession({ required: true, validate: true, expectedUserId: owner });
      if (controller.signal.aborted || requestId !== generation.current) return;
      const sources = papers.slice(0, 8).map((p,i) => ({ id: "P"+(i+1), title: String(p.title || "").slice(0,500), authors: String(p.authors || "").slice(0,500), year: p.year || null, url: safeResearchSourceUrl(p).slice(0,1200) }));
      const funding = fundingResult.items.slice(0,5).map((p,i) => ({ id: "F"+(i+1), title: String(p.title || "").slice(0,500), agency: String(p.agency || "").slice(0,300), deadline: p.deadline || null, source_url: safeResearchSourceUrl({url:p.source_url}).slice(0,1200) }));
      const result = await base44.integrations.Core.InvokeLLM({ expected_user_id: owner, signal:controller.signal, prompt: buildStartupHypothesisPrompt({ project: intake, papers: sources, funding, selectedContext: selected.serialized, retrievalStatus }) });
      if (controller.signal.aborted || requestId !== generation.current) return;
      const next = createProductPlanArtifact(project, owner, { plan: result, selection: contextSelection, selected, sources, funding, retrievalStatus });
      setArtifact(next); setPlan(next.plan);
    } catch (error) { if (requestId === generation.current) setBuildError(error instanceof Error ? error.message : "Product hypothesis generation failed."); }
    finally { if (requestId === generation.current) { controllerRef.current = null; operation.current = null; setLoading(false); } }
  };
  const savePlan = async () => {
    if (!owner || operation.current || savePaused || project.updated_date !== baseVersion || !artifact || !window.confirm("Save this reviewed product hypothesis in your private project? This does not establish commercial or scientific validation.")) return;
    const requestId = ++generation.current; operation.current = requestId; setSaving(true); setBuildError(""); setNotice("");
    let dispatched = false;
    try {
      assertProductProjectSnapshot(project, owner, baseVersion);
      if (artifact.project_id !== project.id) throw new Error("Invalid project hypothesis identity.");
      validateProductPlanText(plan,artifact.sources,artifact.funding);
      const intended = {...artifact,plan,status:"researcher_reviewed_hypothesis"};
      dispatched = true;
      const saved = await base44.entities.Project.updateIfUnchanged(project.id, { startup_plan: intended }, baseVersion, owner);
      if (requestId !== generation.current) return;
      verifyProductPlanReceipt(saved,project.id,owner,intended);
      setBaseVersion(saved.updated_date); setArtifact(saved.startup_plan);
      onSaved?.(saved); setNotice("Product hypothesis saved privately. Review and test its assumptions before relying on it.");
    } catch (error) { if (requestId === generation.current) { if (dispatched) setSavePaused(true); setBuildError(error?.message || "Save not verified. Reload the project before retrying."); } }
    finally { if (requestId === generation.current) { operation.current = null; setSaving(false); } }
  };
  const exportPptx = () => {
    if (operation.current) return;
    try {
      if (!artifact || typeof plan !== "string") throw new Error("Generate or open a saved hypothesis first.");
      assertProductProjectSnapshot(project, owner);
      if (artifact.project_id !== project.id) throw new Error("Invalid project hypothesis identity.");
      validateProductPlanText(plan,artifact.sources,artifact.funding);
      const slides = buildProductPlanSlides(plan,artifact.sources,artifact.funding);
      const bytes = createPitchDeckPptx({slides});
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], {type:"application/vnd.openxmlformats-officedocument.presentationml.presentation"}));
      const link = document.createElement("a"); link.href=url; link.download="eylo-startup-hypothesis.pptx"; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(error) { setBuildError(error?.message || "PowerPoint export failed."); }
  };
  const exportRecoveryText = () => {
    if (operation.current) return;
    try {
      const text = buildProductPlanRecoveryText(project,owner,artifact,plan);
      const url = URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
      try { const link = document.createElement("a"); link.href=url; link.download="eylo-private-unverified-hypothesis.txt"; link.click(); }
      finally { setTimeout(()=>URL.revokeObjectURL(url),1000); }
    } catch(error) { setBuildError(error?.message || "Draft text export failed."); }
  };

  return (
    <div className="p-5 rounded-2xl border border-green-500/20 bg-green-500/5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-green-500/15 border border-green-500/20 flex items-center justify-center">
            <Rocket size={15} className="text-green-400" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">Startup Builder</p>
            <p className="text-[10px] text-muted-foreground">Evidence-informed startup hypothesis from your project</p>
          </div>
        </div>
        {plan && (
          <button onClick={() => setExpanded(!expanded)} className="p-1.5 rounded-lg hover:bg-secondary transition-colors">
            {expanded ? <ChevronUp size={14} className="text-muted-foreground" /> : <ChevronDown size={14} className="text-muted-foreground" />}
          </button>
        )}
      </div>

      {buildError && (
        <div role="alert" className="mb-3 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-xs text-red-700 dark:text-red-300">
          {buildError}
        </div>
      )}

      {(savePaused || project.updated_date !== baseVersion) && <p role="alert" className="mb-3 text-xs text-destructive">Project revision or save needs review. Export your valid draft and reload before saving or regenerating.</p>}
      {!loading && (
        <fieldset className="mb-3 space-y-2 text-xs" disabled={loading || saving}>
          <legend className="font-semibold">Optional project evidence for this request</legend>
          <label className="block">Optional public search query<input className="mt-1 block min-h-10 w-full rounded-lg border border-border bg-background px-3" maxLength={200} value={publicQuery} onChange={event=>setPublicQuery(event.target.value)} placeholder="Public keywords only" /></label><p className="text-muted-foreground">Leave blank for workspace-only drafting. Do not enter private project details in this public search field.</p>
          <p className="text-muted-foreground">Only checked saved records are sent to EYRA. User-authored records are context, not independently verified evidence.</p>
          {[["experiments", "Saved Experiment Lab records"], ["journal", "Saved Research Journal entries"], ["decisions", "Saved project decisions and linked evidence labels"], ["publications", "Saved publication records"]].map(([key, label]) => <label key={key} className="flex min-h-9 items-center gap-2"><input type="checkbox" checked={contextSelection[key]} onChange={(event) => setContextSelection((current) => ({ ...current, [key]: event.target.checked }))} />{label}</label>)}
        </fieldset>
      )}

      {!plan && !loading && (
        <button
          disabled={saving || !owner || savePaused || project.updated_date !== baseVersion} onClick={buildStartup}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-green-500/15 border border-green-500/25 text-green-400 text-sm font-semibold hover:bg-green-500/20 transition-colors"
        >
          <Sparkles size={14} />
          Convert to Startup
        </button>
      )}

      {loading && (
        <div className="flex flex-col items-center py-8">
          <Loader2 size={20} className="text-green-400 animate-spin mb-2" />
          <p className="text-xs text-muted-foreground">EYRA is building your startup plan...</p>
          <button type="button" className="mt-2 min-h-10 text-sm underline" onClick={()=>controllerRef.current?.abort()}>Cancel drafting</button>
        </div>
      )}

      {plan && expanded && (
        <div translate="no" className="mt-3 prose prose-sm max-w-none text-sm prose-headings:text-foreground prose-headings:font-semibold prose-p:text-muted-foreground prose-li:text-muted-foreground prose-strong:text-foreground prose-headings:text-sm">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={{img:()=>null,a:({children})=><span>{children}</span>}}>{plan}</ReactMarkdown>
        </div>
      )}

      {notice && <p role="status" className="text-xs">{notice}</p>}
      {plan && !loading && <div className="space-y-2"><label className="block text-sm">Edit product hypothesis<textarea value={plan} maxLength={64000} disabled={saving} onChange={event => setPlan(event.target.value)} className="w-full rounded-lg border border-border bg-background p-3" rows={8}/></label><button type="button" disabled={saving || !artifact || !owner || savePaused || project.updated_date !== baseVersion} onClick={savePlan} className="min-h-11 rounded-lg border border-border px-3 text-sm">Save reviewed hypothesis</button><button type="button" disabled={saving || !artifact} onClick={exportPptx} className="min-h-11 rounded-lg border border-border px-3 text-sm">Export PowerPoint</button><button type="button" disabled={saving || !artifact || !owner} onClick={exportRecoveryText} className="min-h-11 rounded-lg border border-border px-3 text-sm">Export complete draft text</button><p className="text-xs text-muted-foreground">PowerPoint is limited to 50 slides. Text export retains the full private draft and recorded source register, even when citation validation fails. Keep this recovery file private.</p></div>}
      {plan && !loading && (
        <button
          disabled={saving || !owner || savePaused || project.updated_date !== baseVersion} onClick={buildStartup}
          className="mt-3 text-[10px] text-green-400 hover:underline flex items-center gap-1"
        >
          <Sparkles size={10} /> Regenerate plan
        </button>
      )}
    </div>
  );
}
