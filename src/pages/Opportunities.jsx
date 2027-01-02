import { fundingPromptRecords, fundingCoverageNotice, MAX_RANKED_RECORDS, RANKING_LENGTH_RULE } from '@/lib/funding-prompt.mjs';
import { fundingDeadlineLabel, fundingDeadlineState } from '@/lib/funding-deadline.mjs';
import SourceRecordDetails from '@/components/discovery/SourceRecordDetails';
import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { applyFundingRanking, searchFundingOpportunities } from '@/lib/funding-api';
import {
  filterFundingOpportunities,
  formatFundingComparisonValue,
  getFundingComparisonRecords,
  ambiguousFundingComparisonIds,
  isSafeFundingSourceUrl,
  toggleFundingComparisonSelection,
} from '@/lib/funding-comparison.mjs';
import { promiseWithTimeout } from '@/lib/promise-timeout';
import {
  Bookmark, Award, Loader2, DollarSign, Trophy,
  Rocket, GraduationCap, Sparkles,
  ExternalLink, ShieldCheck
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useToast } from '@/components/ui/use-toast';
import SearchAllLink from '@/components/search/SearchAllLink';
import { useAuth } from '@/lib/AuthContext';
import { getUsableSession } from '@/lib/supabaseClient';

const TYPE_CONFIG = {
  grant: { icon: DollarSign, color: 'bg-primary/15 text-primary', label: 'Grant' },
  competition: { icon: Trophy, color: 'bg-amber-500/15 text-amber-400', label: 'Competition' },
  accelerator: { icon: Rocket, color: 'bg-green-500/15 text-green-400', label: 'Accelerator' },
  scholarship: { icon: GraduationCap, color: 'bg-accent/15 text-accent', label: 'Scholarship' },
  call: { icon: Award, color: 'bg-chart-3/15 text-chart-3', label: 'Call' },
};

const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'grant', label: 'Grants' },
  { key: 'competition', label: 'Competitions' },
  { key: 'accelerator', label: 'Accelerators' },
  { key: 'scholarship', label: 'Scholarships' },
  { key: 'call', label: 'Calls' },
];

const QUICK_SEARCHES = [
  'AI and machine learning research',
  'Climate change innovation',
  'Healthcare technology',
  'Startup funding Europe',
  'University research grants',
  'Deep tech acceleration',
];

const FUNDING_SEARCH_TIMEOUT_MS = 20_000;
const EYRA_RANKING_TIMEOUT_MS = 15_000;

export default function Opportunities() {
  const { user } = useAuth();
  if (!user?.id) return <div className="eylo-page">Sign in to open your private funding workspace.</div>;
  return <OwnedOpportunities key={user.id} ownerId={user.id} />;
}

function OwnedOpportunities({ ownerId }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');
  const [sourceMeta, setSourceMeta] = useState(null);
  const [searchError, setSearchError] = useState('');
  const [rankingError, setRankingError] = useState('');
  const [deadlineFilter, setDeadlineFilter] = useState('all');
  const [fieldFilter, setFieldFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [comparisonIds, setComparisonIds] = useState([]);
  const [savingKeys, setSavingKeys] = useState(() => new Set());
  const searchSequence = useRef(0);
  const searchController = useRef(null);
  const savingKeysRef = useRef(new Set());
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const requireOwner = async () => {
    await getUsableSession({ required: true, validate: true, expectedUserId: ownerId });
  };

  useEffect(() => {
    const term = searchParams.get('q');
    if (term) handleSearch(term);
  }, [searchParams]);

  useEffect(() => () => {
    searchSequence.current += 1;
    searchController.current?.abort();
  }, []);

  const handleSearch = async (searchQuery) => {
    const q = searchQuery || query;
    if (!q.trim()) return;
    searchController.current?.abort();
    const requestId = ++searchSequence.current;
    const controller = new AbortController();
    searchController.current = controller;
    const sourceTimeout = setTimeout(() => {
      controller.abort(new DOMException('Funding source request timed out.', 'TimeoutError'));
    }, FUNDING_SEARCH_TIMEOUT_MS);
    setQuery(q);
    setLoading(true);
    setHasSearched(true);
    setActiveCategory('all');
    setDeadlineFilter('all');
    setFieldFilter('');
    setCountryFilter('');
    setSearchError('');
    setRankingError('');
    setSourceMeta(null);
    setResults([]);
    setComparisonIds([]);

    try {
      // Retrieval first: these fields come directly from the official source.
      const sourceResult = await searchFundingOpportunities(q, 12, { signal: controller.signal });
      clearTimeout(sourceTimeout);
      if (requestId !== searchSequence.current) return;
      setSourceMeta(sourceResult);

      const verified = sourceResult.items.map((item) => ({
        ...item,
        // EU and other providers can return structured budget metadata. Convert
        // it to escaped plain text before it reaches a React text node.
        typical_amount: item.amount == null || item.amount === ''
          ? ''
          : formatFundingComparisonValue(item.amount),
        match_score: null,
        match_reason: '',
        difficulty: 'Unranked',
      }));
      setResults(verified);

      if (verified.length === 0) return;

      try {
        // AI may rank and explain verified records, but cannot create or rewrite them.
        const ranking = await promiseWithTimeout(base44.integrations.Core.InvokeLLM({
          prompt: `You are EYRA Funding Intelligence. Rank ONLY the verified funding records below for this user query.

USER QUERY: "${q}"
RETRIEVED AT: ${sourceResult.retrieved_at}
OFFICIAL SOURCE: ${sourceResult.source}

VERIFIED RECORDS:
${fundingPromptRecords(verified)}

${RANKING_LENGTH_RULE} Use only supplied ids. Do not add opportunities or change factual fields. match_score measures relevance to the query, not probability of winning. difficulty is an eligibility/application-complexity assessment.`,
          response_json_schema: {
            type: 'object',
            properties: {
              ranked: {
                type: 'array',
                minItems: 0,
                maxItems: Math.min(MAX_RANKED_RECORDS, verified.length),
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string', enum: verified.map((item) => item.id) },
                    match_score: { type: 'number', minimum: 0, maximum: 100 },
                    match_reason: { type: 'string' },
                    difficulty: { type: 'string', enum: ['Low', 'Medium', 'High'] },
                  },
                },
              },
            },
          },
          signal: controller.signal,
        }), EYRA_RANKING_TIMEOUT_MS, 'EYRA ranking timed out.', () => controller.abort());

        if (requestId !== searchSequence.current) return;

        setResults(applyFundingRanking(verified, ranking));
      } catch (error) {
        if (requestId === searchSequence.current) {
          setRankingError(
            `Verified opportunities loaded, but EYRA ranking is unavailable: ${error instanceof Error ? error.message : 'unknown error'}`,
          );
        }
      }
    } catch (error) {
      if (requestId === searchSequence.current) {
        setSearchError(controller.signal.aborted
          ? 'Funding search timed out or was cancelled. Please retry.'
          : error instanceof Error ? error.message : 'Funding search failed.');
        setResults([]);
      }
    } finally {
      clearTimeout(sourceTimeout);
      if (requestId === searchSequence.current) {
        if (searchController.current === controller) searchController.current = null;
        setLoading(false);
      }
    }
  };

  const saveOpportunity = async (opp) => {
    const sourceId = opp.source_id || opp.id || opp.source_url || opp.url || opp.title;
    const saveKey = String(sourceId || '');
    if (!saveKey || savingKeysRef.current.has(saveKey)) return;
    savingKeysRef.current.add(saveKey);
    setSavingKeys(current => new Set([...current, saveKey]));
    const projectId = searchParams.get('project_id');
    try {
      await requireOwner();
      const project = projectId ? await base44.entities.Project.get(projectId, ownerId) : null;
      let existing = null;
      try {
        const matches = await base44.entities.SavedOpportunity.filter({ source_id: sourceId }, '-created_date', 1, ownerId);
        existing = Array.isArray(matches) ? matches.find(item => item.source_id === sourceId) || matches[0] : null;
      } catch {
        // Continue with a new library record if the duplicate lookup is unavailable.
      }
      if (existing) {
        if (project && existing.project_id && existing.project_id !== project.id) {
          toast({ title: 'Already linked to another project', description: 'The opportunity was left in its current project.' });
          return;
        }
        if (project && !existing.project_id) {
          await base44.entities.SavedOpportunity.update(existing.id, { project_id: project.id, project_title: project.title || '' });
          toast({ title: `Added to ${project.title || 'project'}`, description: 'Opportunity saved to your Library.' });
          return;
        }
        toast({ title: project ? 'Already in this project' : 'Opportunity already in Library' });
        return;
      }
      const saved = await base44.entities.SavedOpportunity.create({
        title: opp.title,
        type: opp.type,
        description: opp.description,
        source: opp.source || sourceMeta?.source,
        source_id: sourceId,
        url: opp.source_url || opp.url,
        source_url: opp.source_url || opp.url,
        agency: opp.agency,
        eligibility: opp.eligibility,
        country: opp.country || '',
        categories: opp.categories || [],
        deadline: opp.deadline,
        deadline_days: opp.deadline_days,
        amount: opp.amount,
        status: opp.status,
        ...(project ? { project_id: project.id, project_title: project.title || '' } : {}),
      }, ownerId);
      await requireOwner();
      if (!saved?.id) throw new Error('Saved opportunity receipt could not be confirmed.');
      toast({ title: project ? `Added to ${project.title || 'project'}` : 'Opportunity saved to library' });
    } catch (error) {
      toast({
        title: 'Could not save this opportunity',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      savingKeysRef.current.delete(saveKey);
      setSavingKeys(current => {
        const next = new Set(current);
        next.delete(saveKey);
        return next;
      });
    }
  };

  const filteredResults = filterFundingOpportunities(results, {
    category: activeCategory,
    deadline: deadlineFilter,
    field: fieldFilter,
    country: countryFilter,
  });

  const difficultyColor = { Low: 'text-green-400', Medium: 'text-amber-400', High: 'text-red-400' };
  const ambiguousComparisonIds = ambiguousFundingComparisonIds(results);
  const comparisonRecords = getFundingComparisonRecords(filteredResults, comparisonIds, results);
  const comparisonFields = [
    ['type', 'Opportunity type'],
    ['agency', 'Agency / programme'],
    ['status', 'Status'],
    ['deadline', 'Deadline'],
    ['eligibility', 'Eligibility'],
    ['amount', 'Funding amount'],
    ['instruments', 'Funding instruments'],
    ['country', 'Country / region'],
    ['categories', 'Research fields'],
  ];

  return (
    <div className="eylo-page premium-opportunities-page max-w-6xl">
      {/* Header */}
      <div className="mb-10">
        <h1 className="eylo-page-heading">Funding</h1>
        <SearchAllLink className="mt-3" />
      </div>
      {searchParams.get('project_id') && (
        <div className="mb-5 max-w-2xl rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs leading-5 text-foreground">
          Searching for <strong>{searchParams.get('project_title') || 'your project'}</strong>. Saved opportunities are added to this project and your Library.
        </div>
      )}

      {/* Source contract */}
      <div className="mb-8 flex max-w-3xl items-start gap-3 rounded-2xl border border-green-500/20 bg-card/70 p-4 shadow-sm">
        <ShieldCheck size={13} className="text-green-400 flex-shrink-0 mt-0.5" />
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Opportunity details come from the official source. EYRA relevance scores and difficulty labels are estimates, not eligibility decisions or probabilities of success. Always open the source record before applying.
        </p>
      </div>

      {/* Search */}
      <form onSubmit={e => { e.preventDefault(); handleSearch(); }} className="mb-4 flex max-w-2xl flex-col gap-3 sm:flex-row sm:items-end rounded-2xl border border-border/70 bg-card/60 p-3 shadow-sm" aria-busy={loading}>
        <div className="min-w-0 flex-1">
          <label htmlFor="funding-query" className="mb-2 block text-sm font-medium text-foreground">Research topic or project goal</label>
          <input
            id="funding-query"
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="e.g. Renewable energy research"
            className="min-h-12 w-full rounded-xl border border-border bg-background px-4 text-base text-foreground placeholder:text-muted-foreground"
          />
        </div>
        <button type="submit" disabled={!query.trim() || loading}
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40">
          {loading && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
          {loading ? 'Searching funding…' : 'Find funding'}
        </button>
      </form>

      {/* Quick search chips */}
      {!hasSearched && (
        <div className="mb-10 flex flex-wrap gap-2">
          {QUICK_SEARCHES.map(qs => (
            <button
              key={qs}
              onClick={() => handleSearch(qs)}
              className="min-h-11 rounded-full border border-border/60 bg-secondary/40 px-4 text-sm text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all"
            >
              {qs}
            </button>
          ))}
        </div>
      )}

      {searchError && (
        <div role="alert" className="mb-5 max-w-2xl rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-foreground">
          {searchError}
        </div>
      )}

      {rankingError && (
        <div role="status" className="mb-5 max-w-2xl rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-foreground">
          {rankingError}
        </div>
      )}

      {sourceMeta && !loading && (
        <div className="mb-6 flex max-w-4xl flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-background/40 p-3 text-[10px] text-muted-foreground">
          <span className="rounded-full border border-green-500/20 bg-green-500/5 px-2 py-1 text-green-800 dark:text-green-300">
            {results.length} verified records
          </span>
          <span>Source: {sourceMeta.source}</span>
          <span>AI relevance is an estimate of query fit only; it does not estimate eligibility or funding success. Deadline filters use UTC calendar dates, not official closing times. Check the notice and current status before applying.</span>
          {sourceMeta.partial_results && <span className="text-amber-800 dark:text-amber-300">{fundingCoverageNotice(sourceMeta)}</span>}
          <span>Retrieved {new Date(sourceMeta.retrieved_at).toLocaleString()}</span>
        </div>
      )}

      {hasSearched && !loading && results.length > 0 && <div className="mb-6 grid gap-3 rounded-2xl border border-border/70 bg-card/50 p-3 sm:grid-cols-3">
        <select value={deadlineFilter} onChange={(event) => setDeadlineFilter(event.target.value)} aria-label="Filter calls by deadline" className="min-h-11 rounded-lg border border-border bg-secondary px-3 text-sm text-foreground">
          <option value="all">All deadlines</option><option value="active">Date today or later (UTC)</option><option value="expired">Date passed (UTC)</option><option value="unknown">Unknown / ambiguous date</option>
        </select>
        <input value={fieldFilter} onChange={(event) => setFieldFilter(event.target.value)} placeholder="Filter by research field" aria-label="Filter by research field" className="rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-foreground" />
        <input value={countryFilter} onChange={(event) => setCountryFilter(event.target.value)} placeholder="Filter by country or eligibility" aria-label="Filter by country" className="rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-foreground" />
      </div>}

      {ambiguousComparisonIds.size > 0 && <p role="status" className="mb-3 text-xs text-muted-foreground">Some retrieved opportunities have ambiguous source identifiers and cannot be compared. Refine the query or consult the official notice.</p>}
      {comparisonRecords.length > 0 && (
        <section aria-labelledby="funding-comparison-heading" className="mb-8 overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div>
              <h2 id="funding-comparison-heading" className="text-sm font-semibold text-foreground">Compare official opportunities</h2>
              <p className="mt-1 text-[11px] text-muted-foreground">Source-provided fields only. Missing values are marked explicitly.</p>
            </div>
            <button type="button" onClick={() => setComparisonIds([])} className="min-h-11 rounded-lg border border-border px-4 text-sm text-muted-foreground hover:text-foreground">
              Clear
            </button>
          </div>
          <div className="overflow-x-auto" tabIndex={0} aria-label="Scrollable funding comparison">
            <table aria-label="Comparison of selected official funding opportunities" className="min-w-[760px] w-full border-collapse text-left text-xs">
              <caption className="sr-only">Comparison of selected funding opportunities. Missing details are not provided by the source.</caption>
              <thead>
                <tr>
                  <th scope="col" className="w-36 p-3 text-muted-foreground">Field</th>
                  {comparisonRecords.map((record) => (
                    <th scope="col" key={record.id} className="min-w-52 border-l border-border p-3 align-top">
                      <div className="font-semibold text-foreground">{record.title}</div>
                      {isSafeFundingSourceUrl(record.source_url)
                        ? <a href={record.source_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                            Open official source <ExternalLink size={11} />
                          </a>
                        : <span className="mt-2 block text-[10px] text-muted-foreground">Official source link unavailable</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparisonFields.map(([field, label]) => (
                  <tr key={field} className="border-t border-border">
                    <th scope="row" className="p-3 font-medium text-muted-foreground">{label}</th>
                    {comparisonRecords.map((record) => (
                      <td key={record.id} className="border-l border-border p-3 align-top text-foreground">
                        {formatFundingComparisonValue(record[field])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {loading && (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-12 h-12 rounded-full eyra-gradient flex items-center justify-center mb-4 animate-pulse-glow">
            <Sparkles size={20} className="text-white" />
          </div>
          <p className="text-sm font-medium text-foreground">Searching the official funding database...</p>
          <p className="text-xs text-muted-foreground mt-1">Retrieving active records, then EYRA ranks their relevance</p>
        </div>
      )}

      {!loading && hasSearched && results.length > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Category filter */}
          <div className="mb-6 flex items-center gap-2 overflow-x-auto rounded-xl border border-border/70 bg-background/40 p-2 pb-3">
            {CATEGORIES.map(c => (
              <button
                key={c.key}
                onClick={() => setActiveCategory(c.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                  activeCategory === c.key
                    ? 'bg-primary/15 text-primary border border-primary/30'
                    : 'text-muted-foreground hover:text-foreground border border-transparent hover:border-border'
                }`}
              >
                {c.label}
                {c.key !== 'all' && (
                  <span className="ml-1.5 opacity-50">{results.filter(r => r.type === c.key).length}</span>
                )}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredResults.map((opp, i) => {
              const config = TYPE_CONFIG[opp.type] || TYPE_CONFIG.call;
              const Icon = config.icon;
              const saveKey = String(opp.source_id || opp.id || opp.source_url || opp.url || opp.title || '');
              return (
                <div key={opp.id || i} className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm transition-all hover:border-primary/30 card-glow">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase ${config.color}`}>
                          <Icon size={9} /> {config.label}
                        </span>
                        {Number.isFinite(opp.match_score) && (
                          <span className="text-[10px] font-semibold text-primary">AI relevance estimate: {Math.round(opp.match_score)}/100</span>
                        )}
                        {!Number.isFinite(opp.match_score) && (
                          <span className="text-[10px] text-muted-foreground">Relevance unranked</span>
                        )}
                        {opp.difficulty && (
                          <span className={`text-[10px] font-medium ${difficultyColor[opp.difficulty] || 'text-muted-foreground'}`}>
                            {opp.difficulty === 'Unranked' ? 'Difficulty unranked' : `AI difficulty estimate: ${opp.difficulty}`}
                          </span>
                        )}
                        {fundingDeadlineState(opp).dateState === 'expired' && <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">Date passed</span>}
                        {opp.country && <span className="text-[10px] text-muted-foreground">{opp.country}</span>}
                      </div>
                      <h4 className="font-semibold text-sm text-foreground mb-1">{opp.title}</h4>
                      <p className="text-xs text-muted-foreground leading-relaxed mb-2">{opp.description || 'Open the official record for the full announcement.'}</p>
                        {opp.match_reason && <p className="text-[11px] text-primary/90 mb-3"><span className="font-semibold">Estimated relevance rationale:</span> {opp.match_reason}</p>}
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                        {opp.eligibility && (
                          <span><span className="font-medium text-foreground">Eligible:</span> {opp.eligibility}</span>
                        )}
                        {opp.typical_amount && (
                          <span className="text-primary font-semibold">{opp.typical_amount}</span>
                        )}
                        {opp.deadline && (
                          <span><span className="font-medium text-foreground">Deadline:</span> {fundingDeadlineLabel(opp.deadline)}</span>
                        )}
                        {opp.categories?.length > 0 && <span><span className="font-medium text-foreground">Field:</span> {opp.categories.join(', ')}</span>}
                        {opp.agency && <span><span className="font-medium text-foreground">Organization:</span> {opp.agency}</span>}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (ambiguousComparisonIds.has(opp.id)) return;
                          const next = toggleFundingComparisonSelection(comparisonIds, opp.id);
                          if (next === null) {
                            toast({ title: 'Comparison limit reached', description: 'Compare up to three opportunities at a time.' });
                          } else {
                            setComparisonIds(next);
                          }
                        }}
                        disabled={typeof opp.id !== 'string' || !opp.id.trim() || ambiguousComparisonIds.has(opp.id) || (!comparisonIds.includes(opp.id) && comparisonIds.length >= 3)}
                        aria-label={`${comparisonIds.includes(opp.id) ? 'Remove' : 'Add'} ${opp.title} ${comparisonIds.includes(opp.id) ? 'from' : 'to'} comparison`}
                        aria-pressed={comparisonIds.includes(opp.id)}
                        className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40 ${comparisonIds.includes(opp.id) ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground'}`}
                      >
                        {comparisonIds.includes(opp.id) ? 'Remove comparison' : 'Compare'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void saveOpportunity(opp)}
                        disabled={savingKeys.has(saveKey)}
                        aria-label={savingKeys.has(saveKey) ? 'Saving opportunity' : 'Save opportunity to library'}
                        className="p-2.5 rounded-lg hover:bg-secondary transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                        title="Save to library"
                      >
                        <Bookmark size={14} className={savingKeys.has(saveKey) ? 'fill-primary text-primary' : 'text-muted-foreground'} />
                      </button>
                      {isSafeFundingSourceUrl(opp.source_url) && (
                        <SourceRecordDetails record={opp} label="View funding details" />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {!loading && hasSearched && results.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Award size={24} className="text-muted-foreground mb-3" />
          <p className="text-sm text-muted-foreground">No opportunities found. Try a different search.</p>
        </div>
      )}

      {!hasSearched && !loading && (
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            { icon: DollarSign, title: 'Research Grants', desc: 'Government and foundation funding for academic research', color: 'text-primary' },
            { icon: Rocket, title: 'Accelerators', desc: 'Equity + mentorship for early-stage startups and spinouts', color: 'text-green-400' },
            { icon: Trophy, title: 'Competitions', desc: 'Innovation challenges with prizes and visibility', color: 'text-amber-400' },
          ].map(c => {
            const Icon = c.icon;
            return (
              <div key={c.title} className="p-5 rounded-xl border border-border bg-card">
                <Icon size={18} className={`${c.color} mb-3`} />
                <h4 className="font-semibold text-sm text-foreground mb-1">{c.title}</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">{c.desc}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
