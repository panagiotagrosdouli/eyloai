import React, { useMemo, useState } from 'react';
import { safeResearchSourceUrl } from '@/lib/research-source-url.mjs';
import { Save } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { inspectScientificClaim, verifyScientificClaimSave } from '@/lib/scientific-claim-inspector.mjs';

export default function ScientificClaimInspector({ project, ownerId, papers = [], onSaved }) {
  const initial = project?.claim_inspector && typeof project.claim_inspector === 'object' ? project.claim_inspector : null;
  const [claim, setClaim] = useState(initial?.claim || '');
  const [selectedIds, setSelectedIds] = useState(() => new Set((initial?.evidence_ids || []).map(String)));
  const [draft, setDraft] = useState(null);
  const [snapshot, setSnapshot] = useState(initial);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const sources = useMemo(() => papers.filter(paper => paper?.id && (!paper.user_id || paper.user_id === ownerId)
    && paper.project_id === project.id).map(paper => ({
    updated_date: paper.updated_date,
    id: String(paper.id || ''),
    title: paper.title,
    abstract: paper.abstract,
    summary: paper.summary,
    doi: paper.doi,
    url: paper.url || paper.source_url,
    year: paper.year,
    text: paper.text,
    findings: paper.findings,
    peer_reviewed: paper.peer_reviewed,
    full_text_available: paper.full_text_available,
  })), [papers, project.id, ownerId]);

  const selected = sources.filter(source => selectedIds.has(source.id));
  const report = draft?.report || snapshot;
  const current = draft && draft.sources === sources;
  const invalidate = () => {
    setDraft(null);
    setSnapshot(null);
    setMessage('');
    setError('');
  };
  const analyze = () => {
    invalidate();
    setDraft({ sources, report: { ...inspectScientificClaim(claim, selected), generated_at: new Date().toISOString() } });
  };

  const save = async () => {
    if (!current || !report?.ok || !ownerId || saving) return;
    setSaving(true);
    setError('');
    try {
      const next = report;
      const saved = await base44.entities.Project.updateIfUnchanged(project.id, { claim_inspector: next }, project.updated_date, ownerId);
      if (!verifyScientificClaimSave(saved, project.id, ownerId, next)) throw new Error('The claim-inspector save could not be verified.');
      setSnapshot(next);
      setDraft(null);
      setMessage('Inspection saved in this project.');
      onSaved?.(saved);
    } catch (failure) {
      setError(failure?.message || 'The claim could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = id => setSelectedIds(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="claim-inspector-title">
      <h3 id="claim-inspector-title" className="text-lg font-semibold">Scientific Claim Inspector</h3>
      <p className="mt-1 text-sm text-muted-foreground">Deterministic, source-overlap checks for a draft claim. This does not verify causation or establish scientific support.</p>
      <label className="mt-4 block text-sm font-medium" htmlFor="claim-inspector-text">Draft claim</label>
      <textarea id="claim-inspector-text" value={claim} disabled={saving} onChange={event => { invalidate(); setClaim(event.target.value); }} maxLength={2000} rows={3} className="mt-2 w-full rounded-lg border border-border bg-background p-3 text-sm" />
      <fieldset disabled={saving} className="mt-4">
        <legend className="text-sm font-medium">Selected sources ({selected.length} of 12)</legend>
        <div className="mt-2 max-h-44 space-y-2 overflow-auto">
          {sources.map(source => (
            <label key={source.id} className="flex min-h-10 items-start gap-2 rounded-lg border border-border p-2 text-sm">
              <input type="checkbox" checked={selectedIds.has(source.id)} disabled={!selectedIds.has(source.id) && selected.length >= 12} onChange={() => { invalidate(); toggle(source.id); }} className="mt-1 size-4" />
              <span>{source.title || 'Untitled source'}</span>
            </label>
          ))}
          {!sources.length && <p className="text-sm text-muted-foreground">No saved sources are linked to this project.</p>}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={analyze} disabled={saving} className="min-h-11 rounded-lg border border-border px-3 text-sm font-medium">Inspect claim</button>
        <button type="button" onClick={save} disabled={!current || !report?.ok || saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-60"><Save className="size-4" />Save in project</button>
      </div>
      {message && <p role="status" className="mt-3 text-sm">{message}</p>}
      {draft && !current && <p role="alert">The source list changed. Inspect the claim again before saving.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {report && (
        <div className="mt-4 space-y-3 rounded-lg border border-border p-3">
          {snapshot && <p className="text-sm">Saved inspection. Inspect again to compare with the current source text.</p>}
          <p className="text-sm"><strong>Status:</strong> {report.status}</p>
          <p className="text-sm"><strong>Uncertainty:</strong> {report.uncertainty}</p>
          <ul className="space-y-2">{(report.checks || []).map(check => <li key={check.id} className="text-sm"><strong>{check.id}:</strong> {check.detail}</li>)}</ul>
          {Array.isArray(report.evidence) && report.evidence.length > 0 && (
            <details>
              <summary className="cursor-pointer py-2 font-medium">Review source comparisons ({report.evidence.length})</summary>
              <p className="text-xs text-muted-foreground">Word overlap and matching numbers are clues only. Check direction, units and study design in the original paper.</p>
              <ol className="mt-2 space-y-3">
                {report.evidence.map(item => {
                  const href = safeResearchSourceUrl(item);
                  return <li key={item.id} className="break-words text-sm">
                    {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="underline">{item.title}</a> : <strong>{item.title} (no source link)</strong>}
                    <p>{Math.round(item.overlap * 100)}% word overlap &middot; {item.contradiction === 'potential_contradiction' ? 'Possible conflict in direction' : 'Review direction manually'}</p>
                    {item.text_fields?.length > 0 && <p>Compared {item.text_fields.join(', ')}</p>}
                    {item.matched_values?.length > 0 && <p>Matching values {item.matched_values.map(v => [v.value, v.unit].join(' ').trim()).join(', ')}</p>}
                  </li>;
                })}
              </ol>
            </details>
          )}
          {report.reproducibility && <p className="text-xs text-muted-foreground">{report.reproducibility.method} {report.reproducibility.limitations}</p>}
        </div>
      )}
    </section>
  );
}
