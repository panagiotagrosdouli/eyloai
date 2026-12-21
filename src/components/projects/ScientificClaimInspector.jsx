import React, { useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { MAX_CLAIM_SOURCES, claimReportMatchesInputs, inspectScientificClaim, verifyScientificClaimSave } from '@/lib/scientific-claim-inspector.mjs';

export default function ScientificClaimInspector({ project, ownerId, papers = [], onSaved }) {
  const initial = project?.claim_inspector && typeof project.claim_inspector === 'object' ? project.claim_inspector : null;
  const [claim, setClaim] = useState(initial?.claim || '');
  const [selectedIds, setSelectedIds] = useState(() => new Set((Array.isArray(initial?.evidence_ids) ? initial.evidence_ids : []).map(String)));
  const [report, setReport] = useState(initial || null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const sources = useMemo(() => papers.map(paper => ({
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
  })), [papers]);

  const selected = useMemo(() => sources.filter(source => selectedIds.has(source.id)), [sources, selectedIds]);
  const selectionValid = selected.length === selectedIds.size && selected.length <= MAX_CLAIM_SOURCES;
  const reportCurrent = useMemo(() => selectionValid && claimReportMatchesInputs(report, claim, selected),
    [selectionValid, report, claim, selected]);

  const analyze = () => {
    if (!selectionValid || saving) return;
    setError('');
    setReport({ ...inspectScientificClaim(claim, selected), generated_at: new Date().toISOString() });
  };

  const save = async () => {
    if (!reportCurrent || !ownerId || saving) return;
    setSaving(true);
    setError('');
    try {
      const next = report;
      const saved = await base44.entities.Project.updateIfUnchanged(project.id, { claim_inspector: next }, project.updated_date, ownerId);
      if (!verifyScientificClaimSave(saved, project.id, ownerId, next)) throw new Error('The claim-inspector save could not be verified.');
      setReport(next);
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
    else if (next.size < MAX_CLAIM_SOURCES) next.add(id);
    return next;
  });

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="claim-inspector-title">
      <h3 id="claim-inspector-title" className="text-lg font-semibold">Scientific Claim Inspector</h3>
      <p className="mt-1 text-sm text-muted-foreground">Deterministic, source-overlap checks for a draft claim. This does not verify causation or establish scientific support.</p>
      <label className="mt-4 block text-sm font-medium" htmlFor="claim-inspector-text">Draft claim</label>
      <textarea id="claim-inspector-text" value={claim} onChange={event => setClaim(event.target.value)} maxLength={2000} disabled={saving} rows={3} className="mt-2 w-full rounded-lg border border-border bg-background p-3 text-sm" />
      <fieldset className="mt-4">
        <legend className="text-sm font-medium">Selected sources</legend>
        <p className="mt-1 text-xs text-muted-foreground">{selectedIds.size} selected · maximum {MAX_CLAIM_SOURCES} sources per inspection.</p>
        {selected.length !== selectedIds.size && <p role="status" className="mt-1 text-sm text-muted-foreground">Some previously selected sources are no longer available. <button type="button" disabled={saving} className="underline" onClick={() => setSelectedIds(new Set(selected.map(source => source.id)))}>Remove unavailable selections</button></p>}
        <div className="mt-2 max-h-44 space-y-2 overflow-auto">
          {sources.map(source => (
            <label key={source.id} className="flex min-h-10 items-start gap-2 rounded-lg border border-border p-2 text-sm">
              <input type="checkbox" checked={selectedIds.has(source.id)} disabled={saving || (!selectedIds.has(source.id) && selectedIds.size >= MAX_CLAIM_SOURCES)} onChange={() => toggle(source.id)} className="mt-1 size-4" />
              <span>{source.title || 'Untitled source'}</span>
            </label>
          ))}
          {!sources.length && <p className="text-sm text-muted-foreground">No saved sources are linked to this project.</p>}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={analyze} disabled={!selectionValid || saving} className="min-h-11 rounded-lg border border-border px-3 text-sm font-medium disabled:opacity-60">Inspect claim</button>
        <button type="button" onClick={save} disabled={!reportCurrent || !ownerId || saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-60"><Save className="size-4" />Save in project</button>
      </div>
      {report?.ok && !reportCurrent && <p role="status" className="mt-3 text-sm text-muted-foreground">Claim or source evidence changed. Inspect again before saving this report.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {report && (
        <div className="mt-4 space-y-3 rounded-lg border border-border p-3">
          <p className="text-sm"><strong>Status:</strong> {report.status}</p>
          <p className="text-sm"><strong>Uncertainty:</strong> {report.uncertainty}</p>
          <ul className="space-y-2">{(report.checks || []).map(check => <li key={check.id} className="text-sm"><strong>{check.id}:</strong> {check.detail}</li>)}</ul>
          {report.reproducibility && <p className="text-xs text-muted-foreground">{report.reproducibility.method} {report.reproducibility.limitations}</p>}
        </div>
      )}
    </section>
  );
}
