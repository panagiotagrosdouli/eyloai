import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { searchAllPapers } from '@/lib/eyra-api';
import { searchFundingOpportunities } from '@/lib/funding-api';
import { Rocket, Loader2, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { buildResearchToProductContext, buildStartupHypothesisPrompt } from '@/lib/research-to-product-context.mjs';

export default function StartupBuilder({ project }) {
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [buildError, setBuildError] = useState('');
  const [contextSelection, setContextSelection] = useState({ experiments: false, journal: false, decisions: false });
  const generation = useRef(0);

  useEffect(() => {
    generation.current += 1;
    setPlan(null);
    setLoading(false);
    setContextSelection({ experiments: false, journal: false, decisions: false });
    setBuildError('');
  }, [project.id]);

  const buildStartup = async () => {
    const requestId = ++generation.current;
    setLoading(true);
    setBuildError('');

    try {
      const searchQuery = [project.title, project.goal, project.description].filter(Boolean).join(' ');
      const [papers, fundingResult] = await Promise.all([
        searchAllPapers(searchQuery),
        searchFundingOpportunities(searchQuery, 5).catch(() => ({ items: [] })),
      ]);
      if (requestId !== generation.current) return;
      const selected = buildResearchToProductContext(project, contextSelection);
      const result = await base44.integrations.Core.InvokeLLM({
        prompt: buildStartupHypothesisPrompt({ project, papers, funding: fundingResult.items, selectedContext: selected.serialized }),
      });
      if (requestId === generation.current) setPlan(result);
    } catch (error) {
      if (requestId === generation.current) setBuildError(error instanceof Error ? error.message : 'Startup analysis did not complete.');
    } finally {
      if (requestId === generation.current) setLoading(false);
    }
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
        <div role="alert" className="mb-3 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-xs text-red-300">
          {buildError}
        </div>
      )}

      {!loading && (
        <fieldset className="mb-3 space-y-2 text-xs" disabled={loading}>
          <legend className="font-semibold">Optional project evidence for this request</legend>
          <p className="text-muted-foreground">Only checked saved records are sent to EYRA. User-authored records are context, not independently verified evidence.</p>
          {[["experiments", "Saved Experiment Lab records"], ["journal", "Saved Research Journal entries"], ["decisions", "Saved project decisions and linked evidence labels"]].map(([key, label]) => <label key={key} className="flex min-h-9 items-center gap-2"><input type="checkbox" checked={contextSelection[key]} onChange={(event) => setContextSelection((current) => ({ ...current, [key]: event.target.checked }))} />{label}</label>)}
        </fieldset>
      )}

      {!plan && !loading && (
        <button
          onClick={buildStartup}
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
        </div>
      )}

      {plan && expanded && (
        <div className="mt-3 prose prose-sm max-w-none text-sm prose-headings:text-foreground prose-headings:font-semibold prose-p:text-muted-foreground prose-li:text-muted-foreground prose-strong:text-foreground prose-headings:text-sm">
          <ReactMarkdown>{plan}</ReactMarkdown>
        </div>
      )}

      {plan && !loading && (
        <button
          onClick={buildStartup}
          className="mt-3 text-[10px] text-green-400 hover:underline flex items-center gap-1"
        >
          <Sparkles size={10} /> Regenerate plan
        </button>
      )}
    </div>
  );
}
