import { CampusPhoto, ResearcherAvatar } from '@/components/discovery/ResearchPhotos';
import { downloadResearchReport } from '@/lib/research-report-export.mjs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { motion } from 'framer-motion';
import {
  Sparkles, Loader2, Globe, Users, Building2, FlaskConical,
  DollarSign, TrendingUp, Target, ChevronRight, Search, ExternalLink, AlertCircle
} from 'lucide-react';
import { searchOpenAlexAuthors, searchOpenAlexInstitutions, searchOpenAlexWorks } from '@/lib/eyra-api';
import { searchFundingOpportunities } from '@/lib/funding-api';
import { normalizeResearchGapCandidates } from '@/lib/research-gap-candidates.mjs';
import { buildEyraAnalysisEvidence, assertEyraGeneratedPromptWithinBudget } from '@/lib/eyra-evidence-budget.mjs';

const EXAMPLES = [
  'AI for drug discovery',
  'Large language models',
  'Quantum machine learning',
  'CRISPR gene editing',
  'Federated learning',
];

const CATEGORY_CONFIG = {
  top_researchers: { icon: Users, label: 'Researchers', color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20' },
  leading_institutions: { icon: Building2, label: 'Real Institutions', color: 'text-primary', bg: 'bg-primary/10 border-primary/20' },
  top_papers: { icon: FlaskConical, label: 'Top Papers', color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
  major_funders: { icon: DollarSign, label: 'Funders & Grants', color: 'text-chart-3', bg: 'bg-chart-3/10 border-chart-3/20' },
  research_gaps: { icon: Target, label: 'Candidate Questions', color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
};

export default function ResearchBattlefield() {
  const [query, setQuery] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [sourceWarning, setSourceWarning] = useState('');
  const [activeCategory, setActiveCategory] = useState('top_researchers');

  const analyze = async (q) => {
    const searchQuery = q || query;
    if (!searchQuery.trim()) return;
    if (searchQuery.length > 500) {
      setAnalysisError('Enter a research topic of at most 500 characters. Your question was not shortened.');
      return;
    }
    setQuery(searchQuery);
    setLoading(true);
    setReport(null);
    setAnalysisError('');
    setSourceWarning('');
    try {
    // Providers fail independently: absence of a response is not evidence of zero research.
    const results = await Promise.allSettled([
      searchOpenAlexAuthors(searchQuery, 10, { throwOnError: true }),
      searchOpenAlexInstitutions(searchQuery, 6, { throwOnError: true, publicationFallback: true }),
      searchOpenAlexWorks(searchQuery, 8, 'relevance', { throwOnError: true }),
      searchFundingOpportunities(searchQuery, 6),
    ]);
    const [researchers, institutions, papers] = results.slice(0, 3).map(result =>
      result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : []);
    const fundingResult = results[3].status === 'fulfilled' && results[3].value && Array.isArray(results[3].value.items)
      ? results[3].value
      : { items: [], error: 'Funding source temporarily unavailable.' };
    const failedSources = results.slice(0, 3).flatMap((result, index) =>
      result.status === 'rejected' || !Array.isArray(result.value)
        ? [['Researchers', 'Institutions', 'Papers'][index]] : []);
    if (results[3].status === 'rejected' || fundingResult.error) failedSources.push('Funding');
    if (failedSources.length) setSourceWarning(`Partial source data: ${failedSources.join(', ')} unavailable. Empty counts are not proof of no research.`);
    if (failedSources.length === 4) throw new Error('All research and funding sources failed. Try again later.');

    const verifiedFunders = (fundingResult.items || []).map((item) => ({
      name: item.title,
      type: item.agency || 'Official funding opportunity',
      focus: item.description || item.categories?.join(', ') || 'Open the official record for details.',
      typical_amount: item.amount,
      deadline: item.deadline,
      url: item.source_url,
      source_id: item.source_id,
    }));

    // Step 2: AI analyzes ONLY the real data
    const { paperContext, researcherContext, institutionContext } =
      buildEyraAnalysisEvidence(papers, researchers, institutions);

    const hasSufficientData = researchers.length > 0 || institutions.length > 0 || papers.length > 0;

    let aiAnalysis = null;
    if (hasSufficientData) {
      try {
        aiAnalysis = await base44.integrations.Core.InvokeLLM({
        prompt: assertEyraGeneratedPromptWithinBudget(`You are EYRA Research Landscape Analyzer. Analyze ONLY the retrieved records below — do NOT invent papers, names, institutions, statistics, findings, or citations.

Field: "${searchQuery}"

REAL RESEARCHERS (from OpenAlex):
${researcherContext || 'None found'}

REAL INSTITUTIONS (from OpenAlex):
${institutionContext || 'None found'}

REAL PAPERS (from OpenAlex; abstracts may be missing or truncated):
${paperContext || 'None found'}

Treat the retrieved set as incomplete: absence from this search is NOT evidence that a topic is unstudied. Return a concise summary of patterns supported by these records.

For research_gaps, suggest at most 3 tentative research questions only when retrieved abstracts support a concrete rationale. Each object must include question, rationale, context_paper_ids (one or more exact IDs such as P1 from these records), and counterevidence_paper_ids (exact IDs when a retrieved record complicates the question, otherwise an empty array). Never state that a gap is established. If the abstracts do not support a candidate, return an empty array.

Also return: field_summary (2 sentences), competition_level ("Highly Competitive"|"Competitive"|"Emerging"|"Limited Data", a result-count heuristic), maturity ("Early Stage"|"Growing"|"Mature", a rough summary of retrieved publication years), opportunity_score (1-100 planning heuristic, not a probability or validated metric), trend_direction ("Rising"|"Stable"|"Declining", only a rough publication recency signal), key_trends (up to 3 observations tied to titles/years), strategic_entry_points (cautious next-step ideas, not claims of a gap), and eyra_verdict (one sentence that states evidence limits).

Funding records are retrieved separately from an official source. Do not generate or recommend funding programs in this response.`),
        response_json_schema: {
          type: 'object',
          properties: {
            field_summary: { type: 'string' },
            competition_level: { type: 'string' },
            maturity: { type: 'string' },
            opportunity_score: { type: 'number' },
            trend_direction: { type: 'string' },
            research_gaps: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  rationale: { type: 'string' },
                  context_paper_ids: { type: 'array', items: { type: 'string' } },
                  counterevidence_paper_ids: { type: 'array', items: { type: 'string' } },
                },
                required: ['question', 'rationale', 'context_paper_ids', 'counterevidence_paper_ids'],
                additionalProperties: false,
              },
            },
            key_trends: { type: 'array', items: { type: 'string' } },
            strategic_entry_points: { type: 'string' },
            eyra_verdict: { type: 'string' },
          },
        },
        });
      } catch (error) {
        aiAnalysis = { ai_error: error?.message || 'AI analysis was unavailable; verified source records remain below.' };
      }
    }

    setReport({
      researchers,
      institutions,
      papers,
      ...(aiAnalysis || {}),
      research_gaps: normalizeResearchGapCandidates(aiAnalysis?.research_gaps, papers),
      major_funders: verifiedFunders,
      funding_error: fundingResult.error || '',
      has_data: hasSufficientData,
    });
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : 'Research source retrieval failed. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const competitionColor = {
    'Highly Competitive': 'text-red-400 bg-red-500/10 border-red-500/20',
    'Competitive': 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    'Emerging': 'text-green-400 bg-green-500/10 border-green-500/20',
    'Limited Data': 'text-muted-foreground bg-secondary border-border',
  };

  const trendColor = { Rising: 'text-green-400', Stable: 'text-primary', Declining: 'text-red-400' };

  return (
    <div className="eylo-page">
      {/* Header */}
      <div className="mb-6">
        <h1 className="eylo-page-heading">Research Landscape</h1>
        {report && <button type="button" onClick={() => downloadResearchReport({ tool: 'research-landscape', query, analysis: report, sources: [...(report.top_papers || []), ...(report.top_researchers || []), ...(report.leading_institutions || []), ...(report.major_funders || [])], caveat: 'Search results are incomplete; inferred gaps are hypotheses.' })} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-xs font-semibold text-primary hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Export research report (JSON)</button>}
      </div>

      {/* Search */}
      <div className="mb-6">
        <form onSubmit={e => { e.preventDefault(); analyze(); }} className="flex gap-2">
          <div className="flex-1 relative">
            <Globe size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-primary" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              aria-label="Research field, technology or topic"
            placeholder="Enter a research field, technology, or topic..."
              className="w-full h-12 pl-11 pr-4 rounded-xl border border-border bg-secondary text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>
          <button type="submit" disabled={!query.trim() || loading}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-40">
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
            Map Field
          </button>
        </form>
        {!report && !loading && (
          <div className="flex flex-wrap gap-2 mt-3">
            {EXAMPLES.map(ex => (
              <button key={ex} onClick={() => analyze(ex)} className="px-3 py-1.5 rounded-full border border-border/60 bg-secondary/40 text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all">
                {ex}
              </button>
            ))}
          </div>
        )}
      </div>

      {analysisError && !loading && (
        <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-700 dark:text-red-300">
          <span>Research landscape could not load: {analysisError}</span>
          <button type="button" onClick={() => analyze(query)} className="rounded-lg border border-red-500/30 px-3 py-2 font-medium hover:bg-red-500/10">Retry analysis</button>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-16 h-16 rounded-2xl eyra-gradient flex items-center justify-center mb-5 ">
            <Globe size={26} className="text-white" />
          </div>
          <p className="text-sm font-semibold mb-1">Fetching real data from OpenAlex...</p>
          <p className="text-xs text-muted-foreground">Researchers, institutions, and papers — then EYRA analyzes</p>
          <div className="flex gap-1.5 mt-4">
            {[0,1,2,3,4].map(i => (
              <div key={i} className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" style={{ animationDelay: `${i * 0.1}s` }} />
            ))}
          </div>
        </div>
      )}

      {/* Report */}
      {report && !loading && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">

          {/* Data source notice */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-primary/15 bg-primary/5">
            <AlertCircle size={12} className="text-primary flex-shrink-0" />
            <p className="text-[11px] text-muted-foreground">
              Research data: <span className="text-primary font-medium">OpenAlex</span> — {report.researchers.length} researchers, {report.institutions.length} institutions, {report.papers.length} papers. Funding: <span className="text-primary font-medium">Grants.gov</span> — {report.major_funders.length} official records. Landscape labels are AI planning heuristics, not validated forecasts.
            </p>
          </div>

          {sourceWarning && (
            <div role="status" className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-xs text-amber-800 dark:text-amber-300">
              {sourceWarning}
            </div>
          )}

          {report.ai_error && (
            <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-xs text-amber-800 dark:text-amber-300">
              {report.ai_error}
            </div>
          )}

          {!report.has_data && (
            <div className="p-5 rounded-xl border border-border bg-card text-center">
              <p className="text-sm text-muted-foreground">No data found in OpenAlex for this query. Try a broader or different search term.</p>
            </div>
          )}

          {report.has_data && (
            <>
              {/* Overview bar */}
              {report.competition_level && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className={`p-3 rounded-xl border text-center ${competitionColor[report.competition_level] || 'text-muted-foreground border-border bg-secondary'}`}>
                    <p className="text-[10px] uppercase tracking-wider opacity-60 mb-0.5">Competition</p>
                    <p className="text-xs font-bold">{report.competition_level}</p>
                  </div>
                  <div className="p-3 rounded-xl border border-border bg-card text-center">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Maturity</p>
                    <p className="text-xs font-bold text-foreground">{report.maturity || '—'}</p>
                  </div>
                  <div className="p-3 rounded-xl border border-green-500/20 bg-green-500/10 text-center">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">AI opportunity heuristic</p>
                    <p className="text-xl font-black text-green-400">{report.opportunity_score || '—'}</p>
                  </div>
                  <div className="p-3 rounded-xl border border-border bg-card text-center">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Trend</p>
                    <p className={`text-xs font-bold ${trendColor[report.trend_direction] || 'text-foreground'}`}>
                      {report.trend_direction === 'Rising' ? '↑' : report.trend_direction === 'Declining' ? '↓' : '→'} {report.trend_direction || '—'}
                    </p>
                  </div>
                </div>
              )}

              {report.field_summary && (
                <div className="p-4 rounded-xl border border-border/60 bg-secondary/20">
                  <p className="text-sm text-foreground/80 leading-relaxed">{report.field_summary}</p>
                </div>
              )}

              {/* Category tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {Object.entries(CATEGORY_CONFIG).map(([key, cfg]) => {
                  const Icon = cfg.icon;
                  return (
                    <button key={key} type="button" aria-pressed={activeCategory === key} onClick={() => setActiveCategory(key)}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all border ${
                        activeCategory === key ? `${cfg.bg} ${cfg.color}` : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
                      }`}>
                      <Icon size={11} /> {cfg.label}
                    </button>
                  );
                })}
              </div>

              {/* Category content — all REAL data */}
              <div className="space-y-3">
                {activeCategory === 'top_researchers' && (
                  report.researchers.length > 0 ? report.researchers.map((r, i) => (
                    <div key={i} className="flex items-start gap-4 p-4 rounded-xl border border-border bg-card">
                      <ResearcherAvatar person={r} />
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <p className="text-sm font-semibold text-foreground">{r.name}</p>
                          {typeof r.citation_count === 'number' && <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">{r.citation_count.toLocaleString()} citations</span>}
                        </div>
                        <p className="text-xs text-primary mb-0.5">{r.institution}</p>
                        <p className="text-xs text-muted-foreground mb-1">{r.research_areas}</p>
                        <p className="text-[10px] text-muted-foreground">{typeof r.works_count === 'number' ? `${r.works_count} publications` : 'Author of a matching publication'}</p>
                      </div>
                      <a href={r.profile_url} aria-label={`Open original source: ${r.name}`} target="_blank" rel="noopener noreferrer"
                        className="p-1.5 rounded-lg hover:bg-secondary transition-colors flex-shrink-0">
                        <ExternalLink size={11} className="text-muted-foreground" />
                      </a>
                    </div>
                  )) : <p className="text-sm text-muted-foreground text-center py-6">No researchers found for this query in OpenAlex.</p>
                )}

                {activeCategory === 'leading_institutions' && (
                  report.institutions.length > 0 ? report.institutions.map((inst, i) => (
                    <div key={i} className="p-4 rounded-xl border border-border bg-card">
                      <div className="institution-photo"><CampusPhoto name={inst.name} ror={inst.ror} imageUrl={inst.image_url} /></div>
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{inst.name}</p>
                          <p className="text-xs text-muted-foreground">{inst.country} · {inst.type}</p>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold flex-shrink-0">{typeof inst.works_count === 'number' ? `${inst.works_count.toLocaleString()} works` : `${inst.matching_works} of the papers found`}</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">{typeof inst.cited_by_count === 'number' ? `${inst.cited_by_count.toLocaleString()} total citations` : 'Affiliation of authors of matching papers'}</p>
                    </div>
                  )) : <p className="text-sm text-muted-foreground text-center py-6">No institutions found for this query in OpenAlex.</p>
                )}

                {activeCategory === 'top_papers' && (
                  report.papers.length > 0 ? report.papers.map((p, i) => (
                    <div key={i} className="p-4 rounded-xl border border-border bg-card">
                      <div className="flex items-start justify-between gap-3 mb-1">
                        <p className="text-sm font-semibold text-foreground line-clamp-2">{p.title}</p>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-500/10 text-green-400 font-semibold flex-shrink-0">{p.cited_by_count} citations</span>
                      </div>
                      <p className="text-xs text-muted-foreground mb-1">{p.authors?.slice(0, 80)} · {p.year}</p>
                      {p.summary && <p className="text-[10px] text-muted-foreground/70 line-clamp-2">{p.summary}</p>}
                      {p.url && (
                        <a href={p.url} target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 mt-2 text-[10px] text-primary hover:underline">
                          View paper <ExternalLink size={9} />
                        </a>
                      )}
                    </div>
                  )) : <p className="text-sm text-muted-foreground text-center py-6">No papers found for this query.</p>
                )}

                {activeCategory === 'major_funders' && (
                  (report.major_funders || []).length > 0 ? report.major_funders.map((f, i) => (
                    <div key={i} className="p-4 rounded-xl border border-border bg-card">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{f.name}</p>
                          <p className="text-xs text-muted-foreground">{f.type} · {f.focus}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
                            {f.deadline && <span>Deadline: {f.deadline}</span>}
                            {f.source_id && <span>{f.source_id}</span>}
                            {f.url && (
                              <a href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                                Official record <ExternalLink size={9} />
                              </a>
                            )}
                          </div>
                        </div>
                        {f.typical_amount && <p className="text-xs font-bold text-chart-3 flex-shrink-0">{f.typical_amount}</p>}
                      </div>
                    </div>
                  )) : <p className="text-sm text-muted-foreground text-center py-6">{report.funding_error || 'No matching official funding records were returned.'}</p>
                )}

                {activeCategory === 'research_gaps' && (
                  (report.research_gaps || []).length > 0 ? report.research_gaps.map((gap, i) => (
                    <div key={i} className="p-4 rounded-xl border border-green-500/20 bg-green-500/5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-green-400 mb-2">Exploratory question · model inference</p>
                      <p className="text-sm text-foreground flex items-start gap-2">
                        <ChevronRight size={14} className="text-green-400 mt-0.5 flex-shrink-0" />
                        {gap.question}
                      </p>
                      {gap.rationale && <p className="mt-2 text-xs text-muted-foreground">Why it surfaced: {gap.rationale}</p>}
                      <p className="mt-3 text-[10px] text-muted-foreground">Retrieved context (these papers do not prove a gap):</p>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                        {gap.context.map(({ id, paper }) => paper.url && (
                          <a key={id} href={paper.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline">
                            {id}: {paper.title} <ExternalLink size={9} />
                          </a>
                        ))}
                      </div>
                      {gap.counterevidence.length > 0 && (
                        <div className="mt-2 text-[10px] text-amber-800 dark:text-amber-300">
                          <p>Counterevidence in retrieved set:</p>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                            {gap.counterevidence.map(({ id, paper }) => paper.url && (
                              <a key={id} href={paper.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                                {id}: {paper.title} <ExternalLink size={9} />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )) : <p className="text-sm text-muted-foreground text-center py-6">No cited candidate question could be formed from the retrieved abstracts. A broader search may find relevant work outside this result set.</p>
                )}
              </div>

              {/* Trends + entry points */}
              {(report.key_trends?.length > 0 || report.strategic_entry_points) && (
                <div className="grid sm:grid-cols-2 gap-4">
                  {report.key_trends?.length > 0 && (
                    <div className="p-4 rounded-xl border border-border bg-card">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
                        <TrendingUp size={10} /> Key Trends (from real papers)
                      </p>
                      <div className="space-y-1.5">
                        {report.key_trends.map((t, i) => (
                          <p key={i} className="text-xs text-foreground/80 flex items-start gap-1.5">
                            <ChevronRight size={11} className="text-primary mt-0.5 flex-shrink-0" /> {t}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                  {report.strategic_entry_points && (
                    <div className="p-4 rounded-xl border border-primary/20 bg-primary/5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-primary mb-2 flex items-center gap-1.5">
                        <Sparkles size={10} /> Strategic Entry Points
                      </p>
                      <p className="text-xs text-foreground/80 leading-relaxed">{report.strategic_entry_points}</p>
                    </div>
                  )}
                </div>
              )}

              {report.eyra_verdict && (
                <div className="p-4 rounded-xl border border-border/60 bg-secondary/20 flex items-start gap-3">
                  <Sparkles size={13} className="text-primary mt-0.5 flex-shrink-0" />
                  <p className="text-sm text-foreground/80 italic">"{report.eyra_verdict}"</p>
                </div>
              )}
            </>
          )}
        </motion.div>
      )}
    </div>
  );
}
