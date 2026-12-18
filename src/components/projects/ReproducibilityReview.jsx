import React, { useEffect, useRef, useState } from 'react';
import { Download, Save } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import {
  REPRODUCIBILITY_ITEMS, REPRODUCIBILITY_STATUSES, emptyReproducibilityReview,
  validateReproducibilityReview, reproducibilityDocumentationSummary,
  reproducibilityReviewSnapshot, verifyReproducibilitySave, reproducibilityFollowUps,
} from '@/lib/reproducibility-review.mjs';

const LABELS = {
  not_assessed: 'Not assessed',
  documented: 'Documented in material',
  missing: 'Not documented',
  not_applicable: 'Not applicable (explain)',
};

export default function ReproducibilityReview({ project, ownerId, onSaved }) {
  const operationRef = useRef(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; operationRef.current = null; };
  }, []);
  const [review, setReview] = useState(() => project?.reproducibility_review || emptyReproducibilityReview());
  const [baseVersion, setBaseVersion] = useState(project?.updated_date);
  const [saving, setSaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [dirty, setDirty] = useState(false);
  const stale = project?.updated_date !== baseVersion;

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const update = patch => {
    if (operationRef.current) return;
    setReview(current => ({ ...current, ...patch }));
    setDirty(true);
    setMessage('');
  };
  const updateEntry = (id, patch) => {
    if (operationRef.current) return;
    setReview(current => ({
      ...current,
      entries: {
        ...current.entries,
        [id]: { status: 'not_assessed', evidence: '', ...(current.entries?.[id] || {}), ...patch },
      },
    }));
    setDirty(true);
    setMessage('');
  };
  const save = async () => {
    if (!alive.current || operationRef.current || !ownerId || paused || stale || !dirty) return;
    const checked = validateReproducibilityReview(review);
    if (!checked.ok) { setError(checked.errors.join(' ')); return; }
    const operation = {};
    operationRef.current = operation;
    setError(''); setSaving(true);
    const projectId = project.id;
    try {
      const next = { ...checked.value, updated_at: new Date().toISOString() };
      const saved = await base44.entities.Project.updateIfUnchanged(projectId, { reproducibility_review: next }, baseVersion, ownerId);
      if (!alive.current || operationRef.current !== operation) return;
      const verified = verifyReproducibilitySave(saved, projectId, next, ownerId);
      setBaseVersion(saved.updated_date);
      onSaved?.(saved);
      setReview(verified);
      setDirty(false);
      setMessage('Documentation checklist saved privately in this project.');
    } catch (failure) {
      if (!alive.current || operationRef.current !== operation) return;
      setPaused(true);
      setError('Checklist save could not be confirmed. Export your draft or reload the latest saved checklist before retrying.');
    } finally {
      if (operationRef.current === operation) { operationRef.current = null; setSaving(false); }
    }
  };

  const reload = async () => {
    if (!alive.current || operationRef.current || !ownerId) return;
    if (dirty && !window.confirm('Replace this local draft with the latest saved checklist? Export your draft first if you need to keep it.')) return;
    const operation = {};
    operationRef.current = operation;
    setSaving(true); setError(''); setMessage('');
    try {
      const latest = await base44.entities.Project.get(project.id, ownerId);
      if (!alive.current || operationRef.current !== operation) return;
      if (latest?.user_id !== ownerId || latest?.id !== project.id || typeof latest.updated_date !== 'string' || !Number.isFinite(Date.parse(latest.updated_date))) throw new Error('Invalid project receipt.');
      const current = latest.reproducibility_review ?? emptyReproducibilityReview();
      if (latest.reproducibility_review != null && !validateReproducibilityReview(current).ok) throw new Error('Saved checklist is malformed.');
      setReview(current); setBaseVersion(latest.updated_date); setDirty(false); setPaused(false);
      onSaved?.(latest);
      setMessage('Latest saved checklist loaded.');
    } catch {
      if (alive.current && operationRef.current === operation) setError('Latest checklist could not be verified. Your draft is retained.');
    } finally {
      if (operationRef.current === operation) { operationRef.current = null; setSaving(false); }
    }
  };

  const exportJson = () => {
    if (!alive.current || operationRef.current || !ownerId) return;
    try {
      const snapshot = reproducibilityReviewSnapshot(project, review, new Date().toISOString());
      const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }));
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = 'eylo-reproducibility-documentation.json';
        document.body.append(link);
        link.click();
        link.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
      setError('');
      setMessage('Current draft exported; save separately to persist your changes in EYLO.');
    } catch (failure) {
      setError(failure?.message || 'Could not export this checklist.');
    }
  };
  const summary = reproducibilityDocumentationSummary(review);
  const followUps = reproducibilityFollowUps(review);

  return (
    <section className="space-y-5" aria-label="Reproducibility documentation checker">
      <header>
        <h2 className="text-xl font-semibold">Reproducibility documentation checker</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Review your own manuscript, code, dataset or protocol and record where information appears.
          EYLO does not upload or analyze your file, run experiments, independently check evidence,
          or certify that a study is reproducible.
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          {summary.counts.documented} documented · {summary.counts.missing} missing · {summary.counts.not_applicable} not applicable · {summary.counts.not_assessed} not assessed or incomplete
        </p>
      </header>

      <section className="rounded-xl border border-border p-4" aria-labelledby="repro-follow-ups">
        <h3 id="repro-follow-ups" className="font-semibold">Documentation follow-ups ({followUps.length})</h3>
        <p className="mt-1 text-xs text-muted-foreground">Based on your current checklist, including unsaved edits. Documented and not-applicable items count only with a valid source location or explanation. This is not a reproducibility score.</p>
        {followUps.length ? <ul className="mt-2 space-y-2 text-sm">{followUps.map(item => <li key={item.id}><strong>{item.label}</strong> — {item.action} <span className="text-xs text-muted-foreground">({item.reason === 'missing' ? 'Missing' : item.reason === 'explanation_required' ? 'Explanation required' : 'Not assessed'})</span></li>)}</ul> : <p className="mt-2 text-sm">No outstanding checklist entries. Independent reproduction remains unverified.</p>}
      </section>

      <label className="block text-sm font-medium">
        Materials assessed (required)
        <input disabled={saving} maxLength={400} value={review.manuscript_reference || ''} onChange={event => update({ manuscript_reference: event.target.value })}
          placeholder="e.g. Draft manuscript v2, OSF protocol DOI or dataset version"
          className="mt-2 min-h-11 w-full rounded-lg border border-border bg-card px-3" />
      </label>
      <label className="block text-sm font-medium">
        Assessment scope, caveats and changes
        <textarea disabled={saving} maxLength={2000} value={review.scope_notes || ''} onChange={event => update({ scope_notes: event.target.value })} rows={3}
          className="mt-2 w-full rounded-lg border border-border bg-card p-3" />
      </label>

      <div className="space-y-3">
        {REPRODUCIBILITY_ITEMS.map(([id, label, help]) => {
          const entry = review.entries?.[id] || { status: 'not_assessed', evidence: '' };
          return (
            <div key={id} className="rounded-xl border border-border bg-card p-4">
              <h3 className="text-sm font-semibold">{label}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{help}</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-[14rem_1fr]">
                <label className="text-xs font-medium">Review status
                  <select disabled={saving} value={entry.status} onChange={event => updateEntry(id, { status: event.target.value })}
                    className="mt-1 block min-h-10 w-full rounded-lg border border-border bg-background px-2">
                    {REPRODUCIBILITY_STATUSES.map(status => <option key={status} value={status}>{LABELS[status]}</option>)}
                  </select>
                </label>
                <label className="text-xs font-medium">Evidence location / explanation
                  <input disabled={saving} maxLength={1200} value={entry.evidence || ''} onChange={event => updateEntry(id, { evidence: event.target.value })}
                    placeholder="Section, page, table, repository URL, or why not applicable"
                    className="mt-1 block min-h-10 w-full rounded-lg border border-border bg-background px-3" />
                </label>
              </div>
            </div>
          );
        })}
      </div>
      {(paused || stale) && <p role="alert" className="text-sm text-destructive">The saved project changed or a previous save was not confirmed. Export your draft if needed and reload the latest checklist before editing the saved version.</p>}
      {dirty && <p role="status" className="text-xs text-amber-600 dark:text-amber-400">Unsaved checklist changes.</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={save} disabled={saving || paused || stale || !dirty} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          <Save size={15} />{saving ? 'Saving…' : 'Save checklist'}
        </button>
        <button type="button" onClick={reload} disabled={saving} className="min-h-11 rounded-lg border border-border px-4 text-sm">Reload saved checklist</button>
        <button type="button" onClick={exportJson} disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold">
          <Download size={15} />Export documented review JSON
        </button>
      </div>
      <p className="text-xs text-muted-foreground">{summary.disclaimer}</p>
    </section>
  );
}
