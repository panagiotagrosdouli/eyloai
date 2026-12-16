import '@/components/layout/premium-research-surfaces.css';
import React, { useLayoutEffect, useState } from 'react';
import { BookOpen, Loader2, Bookmark, MessageCircle, Send, Trash2, FileText, ShieldCheck } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { savePaperSummary } from '@/lib/paper-summary-persistence';
import { createPaperEvidenceScope } from '@/lib/paper-evidence-scope.mjs';
import { verifiedPmcArticleBody } from '@/lib/paper-full-text.mjs';
import { useToast } from '@/components/ui/use-toast';
import {
  buildPaperQuestionPrompt,
  buildPaperClaimVerificationPrompt,
  buildPaperSummaryPrompt,
  getPaperAbstract,
  PAPER_SUMMARY_MODES,
  verifyPaperQuestionResult,
  verifyPaperClaimResult,
} from '@/lib/paper-summary.mjs';

const summarySchema = {
  type: 'object',
  properties: Object.fromEntries(['objective', 'methodology', 'dataset', 'findings', 'conclusions', 'limitations', 'implications', 'questions'].map((key) => [key, { type: 'string' }])),
};
const answerSchema = {
  type: 'object',
  required: ['answer', 'evidence_quote', 'uncertainty'],
  additionalProperties: false,
  properties: {
    answer: { type: 'string' },
    evidence_quote: { type: 'string' },
    uncertainty: { type: 'string' },
  },
};
const claimSchema = {
  type: 'object',
  required: ['verdict', 'explanation', 'evidence_quote', 'uncertainty'],
  additionalProperties: false,
  properties: {
    verdict: { type: 'string', enum: ['supported', 'partially_supported', 'not_supported_by_supplied_text', 'not_assessable'] },
    explanation: { type: 'string' },
    evidence_quote: { type: 'string' },
    uncertainty: { type: 'string' },
  },
};

async function retrieveEuropePmcFullText(pmcid) {
  const id = String(pmcid || '').trim().toUpperCase();
  if (!/^PMC\d+$/.test(id)) throw new Error('This paper has no verified Europe PMC identifier.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(`https://www.ebi.ac.uk/europepmc/webservices/rest/${id}/fullTextXML`, { signal: controller.signal });
    if (!response.ok) throw new Error(response.status === 404 ? 'No accessible full text is available in Europe PMC.' : `Europe PMC returned ${response.status}.`);
    const xml = await response.text();
    if (xml.length > 1_000_000) throw new Error('The accessible full text is too large to process safely.');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('Europe PMC returned an unreadable full-text record.');
    const body = verifiedPmcArticleBody(doc, id);
    return { text: body.slice(0, 24_000), url: `https://europepmc.org/articles/${id}`, evidence_type: 'full-text-based', source_truncated: body.length > 24_000 };
  } finally {
    clearTimeout(timeout);
  }
}

function initialEvidence(paper) {
  return { text: getPaperAbstract(paper), evidence_type: 'abstract-based', url: paper.url || '' };
}

export default function PaperSummary({ paper, projectId = '' }) {
  const { user } = useAuth();
  const ownerId = user?.id || '';
  // Remount when the account, paper, or supplied evidence changes.
  const contextKey = JSON.stringify([ownerId, paper.source_id, paper.id, paper.doi, paper.url, paper.title, paper.authors, paper.year, paper.pmcid, paper.open_access, getPaperAbstract(paper), paper.eyra_summary, projectId]);
  return <ScopedPaperSummary key={contextKey} paper={paper} projectId={projectId} ownerId={ownerId} />;
}

function ScopedPaperSummary({ paper, projectId, ownerId }) {
  const [summary, setSummary] = useState(paper.eyra_summary || null);
  const [mode, setMode] = useState('standard');
  const [evidence, setEvidence] = useState(() => initialEvidence(paper));
  const [loading, setLoading] = useState(false);
  const [loadingFullText, setLoadingFullText] = useState(false);
  const [asking, setAsking] = useState(false);
  const [checkingClaim, setCheckingClaim] = useState(false);
  const [saving, setSaving] = useState(false);
  const [question, setQuestion] = useState('');
  const [claim, setClaim] = useState('');
  const [claimResult, setClaimResult] = useState(null);
  const [conversation, setConversation] = useState([]);
  const [showQuestions, setShowQuestions] = useState(false);
  const { toast } = useToast();
  const sourceText = evidence.text;
  const paperKey = paper.source_id || paper.id || paper.doi || paper.url || paper.title;
  const [requestScope] = useState(createPaperEvidenceScope);
  useLayoutEffect(() => () => { requestScope.clear(); }, [requestScope]);
  const busy = loading || loadingFullText || asking || checkingClaim || saving;

  const loadFullText = async () => {
    const request = requestScope.begin('fullText');
    if (!request) return;
    setLoadingFullText(true);
    try {
      const fullText = await retrieveEuropePmcFullText(paper.pmcid);
      if (!requestScope.isCurrent(request)) return;
      setEvidence(fullText);
      setSummary(null);
      setConversation([]);
      setQuestion('');
      setClaim('');
      setClaimResult(null);
      toast({ title: 'Accessible article text loaded', description: fullText.source_truncated ? 'Only the first 24,000 characters of the retrieved article body are available for this analysis.' : 'Retrieved article body from Europe PMC using the paper’s PMC identifier.' });
    } catch (error) {
      if (!requestScope.isCurrent(request)) return;
      toast({ title: 'Full text unavailable', description: error?.message || 'Try the official source link.', variant: 'destructive' });
    } finally {
      if (requestScope.finish(request)) setLoadingFullText(false);
    }
  };

  const generate = async () => {
    if (!sourceText || loading) {
      if (!sourceText) toast({ title: 'Source text unavailable', description: 'EYRA needs an accessible abstract or full text to produce an evidence based summary.', variant: 'destructive' });
      return;
    }
    const request = requestScope.begin('summary');
    if (!request) return;
    setLoading(true);
    try {
      const result = await base44.integrations.Core.InvokeLLM({
        response_json_schema: summarySchema,
        prompt: buildPaperSummaryPrompt(paper, mode, evidence),
      });
      if (!requestScope.isCurrent(request)) return;
      setSummary({
        ...result,
        evidence_type: evidence.evidence_type,
        detail_mode: mode,
        source_truncated: evidence.source_truncated === true,
        source_url: evidence.url || paper.url || '',
        generated_at: new Date().toISOString(),
      });
    } catch (error) {
      if (requestScope.isCurrent(request)) toast({ title: 'EYRA could not summarize this paper', description: error?.message || 'Please retry.', variant: 'destructive' });
    } finally {
      if (requestScope.finish(request)) setLoading(false);
    }
  };

  const ask = async (value = question) => {
    const cleanQuestion = String(value || '').trim();
    if (!cleanQuestion || asking) return;
    if (!sourceText) {
      toast({ title: 'Source text unavailable', description: 'EYRA needs an accessible abstract or full text to answer questions about this paper.', variant: 'destructive' });
      return;
    }
    const request = requestScope.begin('question');
    if (!request) return;
    setAsking(true);
    setQuestion('');
    setClaim('');
    setClaimResult(null);
    setConversation(previous => [...previous, { role: 'user', content: cleanQuestion }]);
    try {
      const result = await base44.integrations.Core.InvokeLLM({
        response_json_schema: answerSchema,
        prompt: buildPaperQuestionPrompt(paper, cleanQuestion, conversation, sourceText, evidence.evidence_type, evidence.url),
      });
      if (!requestScope.isCurrent(request)) return;
      setConversation(previous => [...previous, {
        role: 'assistant',
        ...verifyPaperQuestionResult(sourceText, result),
      }]);
    } catch (error) {
      if (!requestScope.isCurrent(request)) return;
      setConversation(previous => [...previous, { role: 'error', content: error?.message || 'EYRA could not answer. Please retry.' }]);
    } finally {
      if (requestScope.finish(request)) setAsking(false);
    }
  };

  const retryLastQuestion = () => {
    const previousQuestion = [...conversation].reverse().find(message => message.role === 'user')?.content;
    if (!previousQuestion) return;
    setConversation(previous => previous.filter(message => message.role !== 'error'));
    ask(previousQuestion);
  };

  const verifyClaim = async () => {
    const cleanClaim = String(claim || '').trim();
    if (!cleanClaim || checkingClaim || !sourceText) return;
    const request = requestScope.begin('claim');
    if (!request) return;
    setCheckingClaim(true);
    setClaimResult(null);
    try {
      const result = await base44.integrations.Core.InvokeLLM({
        response_json_schema: claimSchema,
        prompt: buildPaperClaimVerificationPrompt(paper, cleanClaim, sourceText, evidence.evidence_type, evidence.url),
      });
      if (!requestScope.isCurrent(request)) return;
      setClaimResult({ claim: cleanClaim, ...verifyPaperClaimResult(sourceText, result) });
    } catch (error) {
      if (!requestScope.isCurrent(request)) return;
      setClaimResult({ error: error?.message || 'EYRA could not check this claim. Please retry.' });
    } finally {
      if (requestScope.finish(request)) setCheckingClaim(false);
    }
  };

  const save = async () => {
    if (!summary || saving) return;
    const request = requestScope.begin('save');
    if (!request) return;
    setSaving(true);
    try {
      await savePaperSummary({ entities: base44.entities, paper, sourceText: getPaperAbstract(paper), summary, projectId, ownerId });
      if (requestScope.isCurrent(request)) toast({ title: projectId ? 'Summary saved to project' : 'Summary saved to Library' });
    } catch (error) {
      if (requestScope.isCurrent(request)) toast({ title: 'Could not save summary', description: error?.message || 'Please retry.', variant: 'destructive' });
    } finally {
      if (requestScope.finish(request)) setSaving(false);
    }
  };

  const sourceLabel = evidence.evidence_type === 'full-text-based' ? (evidence.source_truncated ? 'bounded full-text excerpt' : 'accessible article body') : 'abstract';
  const inputId = `paper-question-${String(paperKey).replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return <section className="premium-paper-reader mt-3 border-t border-border/40 pt-3">
    <div className="premium-reader-heading"><BookOpen size={17} aria-hidden="true" /><div><h5>Paper reading desk</h5><p>Work with the accessible source and its evidence.</p></div></div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {sourceText && <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        Summary length
        <select value={mode} onChange={event => setMode(event.target.value)} disabled={busy} aria-label="Summary length" className="min-h-8 rounded-md border border-border bg-background px-2 text-[11px] text-foreground disabled:opacity-60">
          {Object.entries(PAPER_SUMMARY_MODES).map(([key, option]) => <option key={key} value={key}>{option.label}</option>)}
        </select>
      </label>}
      <button type="button" onClick={generate} disabled={busy} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary hover:underline disabled:opacity-60">
        {loading ? <Loader2 size={12} className="animate-spin" /> : <BookOpen size={12} />}{summary ? 'Regenerate with EYRA' : 'Summarize with EYRA'}
      </button>
      {paper.open_access && paper.pmcid && evidence.evidence_type !== 'full-text-based' && <button type="button" onClick={loadFullText} disabled={busy} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-60">{loadingFullText ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />}{loadingFullText ? 'Checking Europe PMC…' : 'Use accessible full text'}</button>}
      <button type="button" onClick={() => setShowQuestions(value => !value)} disabled={!sourceText} aria-expanded={showQuestions} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"><MessageCircle size={12} />Ask this paper</button>
      <button type="button" onClick={() => { setShowQuestions(true); setClaimResult(null); }} disabled={!sourceText} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"><ShieldCheck size={12} />Check a claim</button>
      {summary && <button type="button" onClick={save} disabled={busy} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-60">{saving ? <Loader2 size={12} className="animate-spin" /> : <Bookmark size={12} />}{saving ? 'Saving…' : projectId ? 'Save summary to Project' : 'Save summary to Library'}</button>}
    </div>
    {evidence.source_truncated && <p role="status" className="mt-2 text-[11px] text-muted-foreground">Only the first 24,000 characters of the retrieved article body are used. Missing information in this excerpt does not establish that it is absent from the complete article.</p>}
    {!sourceText && !summary && <p className="mt-2 text-[11px] text-muted-foreground">An accessible abstract or full text is not available for this record.</p>}
    {summary && <div className="premium-reader-summary mt-3 rounded-xl border border-primary/15 bg-primary/5 p-4">
      <p className="mb-3 text-[10px] font-semibold uppercase tracking-wide text-primary">{PAPER_SUMMARY_MODES[summary.detail_mode]?.label || 'Standard'} · {summary.evidence_type === 'full-text-based' ? (summary.source_truncated === true ? 'bounded full-text excerpt' : 'full-text-based (retrieved body; coverage not independently verified)') : 'abstract-based'} summary · verify against source</p>
      <div className="premium-reader-evidence-grid grid gap-2 sm:grid-cols-2">{[
        ['Research objective', summary.objective], ['Methodology', summary.methodology], ['Dataset or participants', summary.dataset], ['Principal findings', summary.findings], ['Conclusions', summary.conclusions], ['Limitations', summary.limitations], ['Practical implications', summary.implications], ['Remaining research questions', summary.questions],
      ].map(([label, value]) => <div key={label}><h5 className="text-[11px] font-semibold text-foreground">{label}</h5><p className="mt-0.5 text-xs leading-5 text-muted-foreground">{value || `Not reported in the supplied ${summary.evidence_type === 'full-text-based' ? 'full text' : 'abstract'}.`}</p></div>)}</div>
      {summary.source_url && <a href={summary.source_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-[11px] text-primary underline">Open source paper</a>}
    </div>}
    {showQuestions && <div className="mt-3 rounded-xl border border-border/70 bg-background p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div><h5 className="text-xs font-semibold text-foreground">Ask EYRA about this paper</h5><p className="mt-1 text-[10px] text-muted-foreground">Answers use the supplied {sourceLabel} and are limited by what it reports. Exact quotations are checked against the excerpt; interpretation still requires researcher review. This conversation is temporary and stays on this page.</p>{(evidence.url || paper.url) && <a href={evidence.url || paper.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[10px] text-primary underline">Open source used for answers</a>}</div>
        {conversation.length > 0 && <button type="button" onClick={() => { requestScope.cancel('question'); setAsking(false); setConversation([]); }} className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-[10px] text-muted-foreground hover:bg-muted" aria-label="Clear paper conversation"><Trash2 size={12} />Clear</button>}
      </div>
      {conversation.length > 0 && <div className="mb-3 max-h-80 space-y-3 overflow-y-auto" aria-live="polite">
        {conversation.map((message, index) => <article key={index} className={message.role === 'user' ? 'ml-6 rounded-lg bg-muted p-3' : 'mr-3 rounded-lg border border-primary/10 bg-primary/5 p-3'}>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{message.role === 'user' ? 'You' : message.role === 'error' ? 'EYRA error' : `EYRA · ${sourceLabel}-based`}</p>
          <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-foreground">{message.content}</p>
          {message.evidenceQuote && <blockquote className="mt-2 border-l-2 border-primary/40 pl-2 text-[11px] italic leading-5 text-muted-foreground">“{message.evidenceQuote}” <span className="not-italic">— supplied {sourceLabel}</span></blockquote>}
          {message.uncertainty && <p className="mt-2 text-[10px] leading-4 text-muted-foreground">Limits: {message.uncertainty}</p>}
          {message.role === 'error' && <button type="button" onClick={retryLastQuestion} disabled={busy} className="mt-2 min-h-8 text-[11px] font-semibold text-primary underline">Retry question</button>}
        </article>)}
        {asking && <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><Loader2 size={12} className="animate-spin" />EYRA is checking the {sourceLabel}…</div>}
      </div>}
      <form onSubmit={event => { event.preventDefault(); ask(); }} className="flex items-end gap-2">
        <label className="sr-only" htmlFor={inputId}>Question about this paper</label>
        <textarea id={inputId} value={question} onChange={event => setQuestion(event.target.value)} maxLength={2_000} rows={2} placeholder="Ask about the methods, findings, limitations…" disabled={busy} className="min-h-12 flex-1 resize-y rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60" />
        <button type="submit" disabled={busy || !question.trim()} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-[11px] font-semibold text-primary-foreground disabled:opacity-50">{asking ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}Ask</button>
      </form>
      <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground"><span>Evidence: supplied {sourceLabel}</span><span>{question.length}/2,000</span></div>
      <form onSubmit={event => { event.preventDefault(); verifyClaim(); }} className="mt-4 border-t border-border/60 pt-3">
        <label className="text-xs font-semibold text-foreground" htmlFor={`${inputId}-claim`}>Check whether the source supports a claim</label>
        <p className="mt-1 text-[10px] leading-4 text-muted-foreground">This checks only the supplied {sourceLabel}; it does not establish whether the research is scientifically correct.</p>
        <div className="mt-2 flex items-end gap-2">
          <textarea id={`${inputId}-claim`} value={claim} onChange={event => setClaim(event.target.value)} maxLength={2_000} rows={2} placeholder="Paste a claim to check against this source…" disabled={busy} className="min-h-12 flex-1 resize-y rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60" />
          <button type="submit" disabled={busy || !claim.trim()} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-[11px] font-semibold text-primary-foreground disabled:opacity-50">{checkingClaim ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}{checkingClaim ? 'Checking…' : 'Check claim'}</button>
        </div>
        {claimResult?.error && <div role="alert" className="mt-2 rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-xs text-destructive">{claimResult.error}<button type="button" onClick={verifyClaim} disabled={busy} className="ml-2 font-semibold underline">Retry</button></div>}
        {claimResult && !claimResult.error && <div role="status" aria-live="polite" className="mt-3 rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide">Source support: {claimResult.verdict.replaceAll('_', ' ')}</p>
          <p className="mt-1 text-xs leading-5">{claimResult.explanation || 'The available source text does not provide a clear explanation.'}</p>
          {claimResult.evidenceQuote && <blockquote className="mt-2 border-l-2 border-primary/40 pl-2 text-[11px] italic leading-5">“{claimResult.evidenceQuote}” <span className="not-italic">— supplied {sourceLabel}</span></blockquote>}
          <p className="mt-2 text-[10px] leading-4 text-muted-foreground">Limits: {claimResult.uncertainty}</p>
          {(evidence.url || paper.url) && <a href={evidence.url || paper.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[10px] text-primary underline">Open source used for this check</a>}
        </div>}
      </form>
    </div>}
  </section>;
}
