import { projectSearchTerms } from '@/lib/home/day-board.mjs';
import { EyraOrb } from '@/components/brand/BrandLogo';
import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import {
  Sparkles, Loader2, FileText, Users,
  RefreshCw, ChevronDown, ChevronUp, ExternalLink, Zap
} from 'lucide-react';
import { searchOpenAlexWorks, searchOpenAlexAuthors } from '@/lib/eyra-api';

/**
 * EyraDigitalTwin — shows REAL data EYRA found for this project.
 * Uses OpenAlex to fetch actual papers and researchers.
 */
export default function EyraDigitalTwin({ project }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const requestIdRef = useRef(0);

  const readCache = key => {
    try { return localStorage.getItem(key); } catch { return null; }
  };

  const writeCache = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* The scan remains usable for this visit. */ }
  };

  useEffect(() => {
    requestIdRef.current += 1;
    setReport(null);
    setError('');
    setLoading(false);
    if (!project?.id) return undefined;
    const cacheKey = `eyra_twin_v2_${project.id}_${new Date().toDateString()}`;
    const cached = readCache(cacheKey);
    if (cached) {
      try { setReport(JSON.parse(cached)); } catch { /* Ignore a corrupt optional cache. */ }
    }
    return undefined;
  }, [project?.id]);

  const generate = async (cacheKey) => {
    if (!project) return;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setError('');
    const key = cacheKey || `eyra_twin_v2_${project.id}_${new Date().toDateString()}`;
    try {
      // Topic words only: a cut-off goal sentence matches nothing in an index.
      const searchQuery = projectSearchTerms(project) || String(project.title || '').trim();

      // Fetch REAL data from OpenAlex.
      const [papers, researchers] = await Promise.all([
        searchOpenAlexWorks(searchQuery, 5),
        searchOpenAlexAuthors(searchQuery, 4),
      ]);
      if (requestId !== requestIdRef.current) return;

      const hasPapers = papers.length > 0;
      const hasResearchers = researchers.length > 0;

      if (!hasPapers && !hasResearchers) {
        // No real data found — show honest empty state.
        const emptyReport = {
          papers,
          researchers,
          highlights: [],
          next_recommendation: 'Try running a full EYRA Analysis on this project to get research insights. Make sure the project title and goal are descriptive enough for EYRA to search.',
          health_score: null,
          no_data: true,
        };
        setReport(emptyReport);
        writeCache(key, emptyReport);
        return;
      }

      // AI analyzes REAL data only.
      const paperContext = papers.map((p, i) =>
        `[Paper ${i + 1}] "${p.title}" by ${p.authors || 'Unknown'} (${p.year}) — ${p.cited_by_count} citations — ${p.source}`
      ).join('\n');

      const researcherContext = researchers.map((r, i) =>
        `[Researcher ${i + 1}] ${r.name} — ${r.institution} — ${r.works_count ?? 'unknown'} works, ${r.citation_count ?? 'unknown'} citations`
      ).join('\n');

      let analysis = { highlights: [], next_recommendation: '' };
      let aiError = '';
      try {
        analysis = await base44.integrations.Core.InvokeLLM({
        prompt: `You are EYRA. Analyze ONLY the real data below for this project and produce a brief intelligence summary.

Project: "${project.title}"
Goal: "${project.goal || ''}"

REAL PAPERS FOUND (from OpenAlex):
${paperContext || 'None found'}

REAL RESEARCHERS FOUND (from OpenAlex):
${researcherContext || 'None found'}

Based ONLY on this real data, provide:
1. highlights: array of 2-3 specific, honest observations about what was found (reference actual paper titles and researcher names from the data)
2. next_recommendation: one specific, actionable next step for this project based on the gaps or opportunities visible in the real data

Do NOT invent papers, researcher names, or statistics not in the data above.`,
      response_json_schema: {
        type: 'object',
        properties: {
          highlights: { type: 'array', items: { type: 'string' } },
          next_recommendation: { type: 'string' },
        },
        },
        });
      } catch (analysisError) {
        aiError = analysisError instanceof Error ? analysisError.message : 'EYRA analysis unavailable';
      }

      if (requestId !== requestIdRef.current) return;
      const result = {
        papers,
        researchers,
        highlights: analysis.highlights || [],
        next_recommendation: analysis.next_recommendation || '',
        ai_error: aiError,
        no_data: false,
      };

      setReport(result);
      writeCache(key, result);
    } catch (scanError) {
      if (requestId !== requestIdRef.current) return;
      setReport(null);
      setError(scanError instanceof Error ? scanError.message : 'EYRA could not scan this project.');
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  };

  const refresh = () => {
    const key = `eyra_twin_v2_${project.id}_${new Date().toDateString()}`;
    try { localStorage.removeItem(key); } catch { /* The new scan can still run without cache access. */ }
    setReport(null);
    generate(key);
  };

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden">
      {/* Header */}
      <div
        className="flex items-center gap-3 px-5 py-4"
      >
        <div className="relative flex-shrink-0">
          <div className="w-9 h-9 rounded-xl overflow-hidden bg-white">
            <EyraOrb className="w-full h-full" decorative={false} />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60 mb-0.5">Project Intelligence</p>
          <p className="text-sm font-semibold text-foreground">
            {loading ? 'EYRA is scanning OpenAlex...' :
             report?.no_data ? 'No data found — refine your project description' :
             report ? `Found ${report.papers.length} papers · ${report.researchers.length} researchers` :
             'EYRA is ready to scan'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {report && !loading && (
            <button type="button" aria-label="Refresh" onClick={(e) => { e.stopPropagation(); refresh(); }}
              className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground transition-colors">
              <RefreshCw size={12} />
            </button>
          )}
          <button type="button" onClick={() => setCollapsed(value => !value)} aria-expanded={!collapsed} aria-label={collapsed ? 'Show project intelligence' : 'Hide project intelligence'} className="rounded p-1 text-muted-foreground hover:bg-secondary">
            {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="px-5 pb-5">
          {loading && (
            <div className="flex items-center gap-2 py-4">
              <Loader2 size={14} className="animate-spin text-primary" />
              <span className="text-xs text-muted-foreground">Fetching real papers and researchers from OpenAlex...</span>
            </div>
          )}

          {!report && !loading && (
            <div className="rounded-xl border border-dashed border-border p-5 text-center">
              <p className="text-xs leading-5 text-muted-foreground">Run an on-demand scan of OpenAlex for papers and researchers related to this project.</p>
              {error && <p role="alert" className="mt-3 text-xs leading-5 text-destructive">The scan failed: {error}</p>}
              <button type="button" onClick={() => generate()} className="mt-3 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">{error ? 'Retry scan' : 'Scan project sources'}</button>
            </div>
          )}

          {report && !loading && !report.no_data && (
            <div className="space-y-4">
              {report.ai_error && (
                <div role="status" className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] text-amber-800 dark:text-amber-300">
                  Source records loaded, but EYRA analysis did not complete: {report.ai_error}
                </div>
              )}

              {/* Real stats */}
              <div className="grid grid-cols-2 gap-2">
                <div className="text-center p-3 rounded-xl bg-secondary/30">
                  <FileText size={13} className="text-primary mx-auto mb-1" />
                  <p className="font-bold text-lg font-heading text-primary">{report.papers.length}</p>
                  <p className="text-[9px] text-muted-foreground">Real Papers Found</p>
                </div>
                <div className="text-center p-3 rounded-xl bg-secondary/30">
                  <Users size={13} className="text-cyan-400 mx-auto mb-1" />
                  <p className="font-bold text-lg font-heading text-cyan-400">{report.researchers.length}</p>
                  <p className="text-[9px] text-muted-foreground">Real Researchers</p>
                </div>
              </div>

              {/* Real papers list */}
              {report.papers.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">Recent Papers (OpenAlex)</p>
                  {report.papers.slice(0, 3).map((p, i) => (
                    <div key={i} className="flex items-start gap-2.5 p-3 rounded-xl bg-secondary/30 border border-border/40">
                      <FileText size={11} className="text-primary flex-shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-foreground leading-tight mb-0.5 line-clamp-2">{p.title}</p>
                        <p className="text-[10px] text-muted-foreground">{p.authors?.slice(0, 50)} · {p.year} · {p.cited_by_count} citations</p>
                      </div>
                      {p.url && (
                        <a href={p.url} aria-label={`Open original source: ${p.title}`} target="_blank" rel="noopener noreferrer"
                          className="p-1 rounded hover:bg-secondary transition-colors flex-shrink-0">
                          <ExternalLink size={10} className="text-muted-foreground" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* AI highlights based on real data */}
              {report.highlights?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">EYRA Analysis</p>
                  {report.highlights.map((h, i) => (
                    <div key={i} className="flex items-start gap-2.5 p-3 rounded-xl bg-primary/5 border border-primary/15">
                      <Sparkles size={11} className="text-primary flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-muted-foreground leading-relaxed">{h}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* EYRA recommendation */}
              {report.next_recommendation && (
                <div className="flex items-start gap-3 p-3.5 rounded-xl border border-primary/20 bg-primary/5">
                  <Zap size={13} className="text-primary flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-primary mb-1">EYRA Recommends</p>
                    <p className="text-xs text-foreground leading-relaxed">{report.next_recommendation}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {report?.no_data && (
            <div className="py-4 text-center">
              <p className="text-xs text-muted-foreground leading-relaxed mb-2">
                No papers or researchers found in OpenAlex for this project's topic. Make sure your project title and goal clearly describe the research area.
              </p>
              <p className="text-xs text-primary">{report.next_recommendation}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
