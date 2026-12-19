import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { buildResearchQuestionDraft, verifyResearchQuestionSave } from '@/lib/research-question-builder.mjs';

const INITIAL = { population: '', intervention: '', comparator: '', outcome: '', timeframe: '', questionType: 'association' };

export default function ResearchQuestionBuilder({ project, ownerId, onSaved }) {
  const stored = project?.research_question_builder;
  const [fields, setFields] = useState(stored?.fields ? { ...INITIAL, ...stored.fields, questionType: stored.question_type || 'association' } : INITIAL);
  const [draft, setDraft] = useState(/** @type {any} */ (stored?.question ? buildResearchQuestionDraft({ ...stored.fields, questionType: stored.question_type }) : null));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const update = (key, value) => setFields(current => ({ ...current, [key]: value }));
  const generate = () => setDraft(buildResearchQuestionDraft(fields));
  const save = async () => {
    if (!draft?.ok || !ownerId || saving) return;
    setSaving(true);
    setError('');
    try {
      const next = { ...draft, fields: Object.fromEntries(Object.entries(fields).filter(([key]) => key !== 'questionType')) };
      const saved = await base44.entities.Project.updateIfUnchanged(project.id, { research_question_builder: next }, project.updated_date, ownerId);
      if (!verifyResearchQuestionSave(saved, project.id, ownerId, next)) throw new Error('The research-question save could not be verified.');
      setDraft(next);
      onSaved?.(saved);
    } catch (failure) {
      setError(failure?.message || 'The research question could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const inputs = [
    ['population', 'Population / unit of analysis'],
    ['intervention', 'Intervention or exposure'],
    ['comparator', 'Comparator or reference'],
    ['outcome', 'Outcome'],
    ['timeframe', 'Timeframe (optional)'],
  ];

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="research-question-title">
      <h3 id="research-question-title" className="text-lg font-semibold">Research Question Builder</h3>
      <p className="mt-1 text-sm text-muted-foreground">Structures a draft question for review. It does not establish feasibility, novelty or a valid study design.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {inputs.map(([key, label]) => (
          <label key={key} className="text-sm font-medium">
            {label}
            <input value={fields[key]} onChange={event => update(key, event.target.value)} maxLength={500} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3" />
          </label>
        ))}
        <label className="text-sm font-medium">Question type
          <select value={fields.questionType} onChange={event => update('questionType', event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-background px-3">
            <option value="association">Association</option>
            <option value="comparison">Comparison</option>
            <option value="prediction">Prediction</option>
            <option value="qualitative">Qualitative</option>
          </select>
        </label>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={generate} className="min-h-11 rounded-lg border border-border px-3 text-sm font-medium">Build draft</button>
        <button type="button" onClick={save} disabled={!draft?.ok || saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-60"><Save className="size-4" />Save in project</button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {draft && (
        <div className="mt-4 rounded-lg border border-border p-3">
          {draft.ok ? <p className="text-sm"><strong>Draft:</strong> {draft.question}</p> : <p className="text-sm">Complete: {(draft.missing || []).join(', ')}</p>}
          <ul className="mt-3 space-y-2">{(draft.checks || []).map(check => <li key={check.id} className="text-xs text-muted-foreground"><strong>{check.id}:</strong> {check.detail}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
