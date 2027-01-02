import React, { useState } from 'react';
import { CircleAlert, Loader2, SearchCheck } from 'lucide-react';
import { apiUrl } from '@/lib/api-url';
import { verifyCitation, citationVerificationPresentation, citationLookupTarget } from '@/lib/citation-verification.mjs';

function statusStyle(tone) {
  if (tone === 'danger') return 'border-destructive/30 bg-destructive/5 text-destructive';
  if (tone === 'warning') return 'border-amber-500/20 bg-amber-500/5 text-amber-800 dark:text-amber-200';
  return 'border-border bg-muted/40 text-muted-foreground';
}

function FieldStatus({ status }) {
  const labels = { match: 'Match', mismatch: 'Mismatch', unavailable: 'Unavailable' };
  return <span className={status === 'match' ? 'font-medium text-emerald-700 dark:text-emerald-300' : status === 'mismatch' ? 'font-medium text-destructive' : 'text-muted-foreground'}>{labels[status] || status}</span>;
}

export default function CitationVerification({ paper }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const verify = async () => {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      setResult(await verifyCitation(paper, (path, options) => fetch(apiUrl(path), options)));
    } catch (verificationError) {
      setResult(null);
      setError(verificationError?.message || 'Citation verification failed. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const presentation = citationVerificationPresentation(result);
  const source = result?.source || citationLookupTarget(paper)?.source || 'Source';
  const Icon = presentation?.tone === 'neutral' ? SearchCheck : CircleAlert;
  return <div className="mt-2">
    <button type="button" onClick={verify} disabled={loading} className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-[11px] font-medium text-foreground hover:bg-muted disabled:opacity-60">
      {loading ? <Loader2 size={12} className="animate-spin" /> : <SearchCheck size={12} />}
      {loading ? `Checking ${source}…` : result ? 'Check citation again' : 'Verify citation metadata'}
    </button>
    {error && <div role="alert" className="mt-2 flex items-start justify-between gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-[11px] text-destructive"><span>{error}</span><button type="button" onClick={verify} className="shrink-0 font-semibold underline">Retry</button></div>}
    {result && <div role="status" aria-live="polite" className={`mt-2 rounded-lg border p-3 ${statusStyle(presentation?.tone)}`}>
      <div className="flex items-center gap-1.5 text-xs font-semibold"><Icon size={14} />{presentation?.label}</div>
      <p className="mt-1 text-[10px]">Bibliographic metadata: {result.status}. Scientific validity is not assessed.</p>
      <p className="mt-1 text-[11px] leading-5">{result.note}</p>
      {result.fields.length > 0 && <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[30rem] border-collapse text-left text-[10px]">
          <thead><tr className="border-b border-current/10"><th scope="col" className="py-1.5 pr-3 font-semibold">Metadata</th><th scope="col" className="py-1.5 pr-3 font-semibold">Saved record</th><th scope="col" className="py-1.5 pr-3 font-semibold">{source}</th><th scope="col" className="py-1.5 font-semibold">Check</th></tr></thead>
          <tbody>{result.fields.map(field => <tr key={field.label} className="border-b border-current/5 align-top"><th scope="row" className="py-1.5 pr-3 font-medium">{field.label}</th><td className="max-w-48 break-words py-1.5 pr-3">{String(field.savedValue ?? '')}</td><td className="max-w-48 break-words py-1.5 pr-3">{String(field.sourceValue ?? '')}</td><td className="py-1.5"><FieldStatus status={field.status} /></td></tr>)}</tbody>
        </table>
      </div>}
      {result.journal && <p className="mt-2 text-[10px]">Journal in Crossref: {result.journal}</p>}
      {result.retractionStatus && <div className={`mt-2 rounded-md border p-2 text-[10px] ${result.updateNotices?.some(update => update.isRetraction) ? 'border-destructive/30 bg-destructive/5 text-destructive' : 'border-current/10 bg-background/50'}`}>
        <p className="font-semibold">Crossref update notices: {result.retractionStatus}</p>
        {!result.updateNotices?.some(update => update.isRetraction) && <p className="mt-0.5">An absent notice is inconclusive; it does not confirm that no correction or retraction exists.</p>}
        {result.integrityNotices?.map((update, index) => <div key={`${update.doi || update.kind}-${index}`} className="mt-1">
          <span>{update.label} · {update.source} · {update.noticeDate || 'Notice date not supplied or invalid'}</span>
          {update.doi && <a href={`https://api.crossref.org/works/${encodeURIComponent(update.doi)}`} target="_blank" rel="noopener noreferrer" className="ml-2 underline">Open notice record</a>}
        </div>)}
      </div>}
      {result.updatedWorks?.length > 0 && <div className="mt-2 text-[10px]">
        <p className="font-semibold">This record is linked as an update to another work; this does not establish that the current record is retracted.</p>
        {result.updatedWorks.map((update, index) => <div key={index}>{update.doi ? <a href={`https://api.crossref.org/works/${encodeURIComponent(update.doi)}`} target="_blank" rel="noopener noreferrer" className="underline">Open affected work record</a> : 'Affected work DOI not supplied'}</div>)}
      </div>}
      {result.sourceUrl && <a href={result.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[10px] underline">Open {source} record</a>}
    </div>}
  </div>;
}
