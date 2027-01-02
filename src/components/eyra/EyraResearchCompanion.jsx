import React, { useLayoutEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { getCapabilities } from '@/lib/capabilities';
import { promiseWithTimeout } from '@/lib/promise-timeout';
import { requestResearchCompanion } from '@/lib/research-companion-request.mjs';
import { Loader2, ChevronDown, ChevronUp, BookOpen } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Read-only research suggestions derived from paper metadata. */
export default function EyraResearchCompanion({ paper, userInterests = '' }) {
  const { user, status } = useAuth();
  const ownerId = status === 'authenticated' ? user?.id : null;
  if (!ownerId) return null;
  return <ScopedCompanion key={JSON.stringify([ownerId, paper.id, paper.source_id, paper.doi, paper.title, paper.authors, paper.year, userInterests])} paper={paper} userInterests={userInterests} ownerId={ownerId} />;
}

function ScopedCompanion({ paper, userInterests, ownerId }) {
  const [open, setOpen] = useState(false);
  const [insight, setInsight] = useState('');
  const [phase, setPhase] = useState('idle');
  const currentRequest = useRef(null);
  const busy = phase === 'checking' || phase === 'running';

  const abortCurrent = () => {
    const controller = currentRequest.current;
    currentRequest.current = null;
    controller?.abort();
  };
  useLayoutEffect(() => () => {
    const controller = currentRequest.current;
    currentRequest.current = null;
    controller?.abort();
  }, []);

  const generate = async () => {
    if (insight) { setOpen(value => !value); return; }
    if (currentRequest.current) return;
    const controller = new AbortController();
    currentRequest.current = controller;
    setPhase('checking');
    setOpen(true);
    try {
      const result = await requestResearchCompanion({
        ownerId,
        signal: controller.signal,
        checkAvailability: () => getCapabilities({ refresh: true }),
        onAvailable: () => { if (currentRequest.current === controller) setPhase('running'); },
        invoke: options => promiseWithTimeout(base44.integrations.Core.InvokeLLM(options), 15_000, 'EYRA request timed out.', () => controller.abort()),
        prompt: `You are EYRA Research Companion. Given this paper's metadata, provide a brief structured companion guide. Do not claim to have read the paper or verified its findings.

Paper: "${paper.title}"
Authors: ${paper.authors || 'Unknown'}
Year: ${paper.year || 'Unknown'}
User Interests: ${userInterests || 'research and innovation'}

Respond in markdown (max 180 words total):

## Related Directions
2-3 research angles to explore next (not specific paper titles — search terms and themes)

## Questions to Consider
2 open research questions to investigate

## Who to Find
What type of researcher or lab expertise to look for next

Keep it brief, specific, and actionable. Do not invent paper titles or researcher names.`,
      });
      if (currentRequest.current !== controller) return;
      setPhase(result.status);
      if (result.status === 'ready') setInsight(result.guide);
    } catch {
      if (currentRequest.current === controller) setPhase('error');
    } finally {
      if (currentRequest.current === controller) currentRequest.current = null;
    }
  };

  const cancel = () => {
    abortCurrent();
    setPhase('cancelled');
  };
  const label = phase === 'checking' ? 'Checking EYRA availability…'
    : phase === 'running' ? 'EYRA preparing guide…'
      : phase === 'unavailable' || phase === 'unverified' ? 'Check EYRA again'
        : phase === 'error' ? 'Retry EYRA Research Companion' : 'EYRA Research Companion';

  return (
    <div className="mt-3 border-t border-border/40 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void generate()} disabled={busy} aria-expanded={open}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60">
          {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <BookOpen size={14} aria-hidden="true" />}
          {label}
          {!busy && insight && (open ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />)}
        </button>
        {busy && <button type="button" onClick={cancel} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Cancel request</button>}
      </div>
      {busy && <p role="status" className="sr-only">{label}</p>}
      {phase === 'unavailable' && <p role="status" className="mt-2 text-xs leading-5 text-muted-foreground">EYRA is not enabled on this deployment. You can still read, organize and link your sources.</p>}
      {phase === 'unverified' && <p role="alert" className="mt-2 text-xs leading-5 text-muted-foreground">EYRA availability could not be verified. Check again when your connection is restored.</p>}
      {phase === 'error' && <p role="alert" className="mt-2 text-xs leading-5 text-destructive">EYRA could not complete this guide. Retry when you are ready.</p>}
      {phase === 'cancelled' && <p role="status" className="mt-2 text-xs leading-5 text-muted-foreground">Request cancelled in this view. No guide was saved.</p>}
      {open && insight && (
        <div className="mt-2 break-words rounded-xl border border-primary/15 bg-primary/5 p-3">
          <p className="mb-2 text-xs leading-5 text-muted-foreground">AI suggestions based on paper metadata, not verified findings. Check the original source.</p>
          <div translate="no" className="prose prose-sm max-w-none prose-headings:text-xs prose-headings:font-semibold prose-headings:text-primary prose-headings:mb-1 prose-headings:mt-2 prose-p:text-muted-foreground prose-li:text-muted-foreground prose-p:my-0.5 prose-ul:my-0.5 text-xs">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{insight}</ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
}
