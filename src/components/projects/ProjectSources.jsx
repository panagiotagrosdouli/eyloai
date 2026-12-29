import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, Search } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import PaperSummary from '@/components/eyra/PaperSummary';
import { safeResearchSourceUrl } from '@/lib/research-source-url.mjs';
import { hasEvidenceMatrixSaveReceipt } from '@/lib/evidence-matrix-studio.mjs';
import { SOURCE_STANCES, citationText, sourceStance, withSourceAnnotation } from '@/lib/project-sources.mjs';
import './project-sources.css';

/** One place to read a saved source, judge it and keep a note beside it. */
export default function ProjectSources({ project, ownerId, papers, onProjectSaved }) {
  const [selectedId, setSelectedId] = useState('');
  const [drafts, setDrafts] = useState({});
  const [status, setStatus] = useState({ type: '', text: '' });
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const annotations = project.evidence_matrix?.annotations || {};
  const paper = papers.find(item => String(item.id) === selectedId) || papers[0];
  const searchLinks = (
    <div className="src-links">
      <Link to="/search" className="src-button is-primary"><Search size={16} aria-hidden="true" /> Search for sources</Link>
      <Link to={'/literature-review?project_id=' + encodeURIComponent(project.id)} className="src-button">Literature review</Link>
    </div>
  );

  if (!paper) {
    return (
      <section className="src-empty" aria-labelledby="sources-title">
        <h2 id="sources-title">No sources in this project yet</h2>
        <p>Search for a paper and save it to this project. It will appear here, ready to read and judge.</p>
        {searchLinks}
      </section>
    );
  }

  const id = String(paper.id);
  const saved = annotations[id] || {};
  const note = drafts[id] ?? saved.note ?? '';
  const stance = sourceStance(annotations, id);
  const url = safeResearchSourceUrl(paper);
  const checked = papers.filter(item => sourceStance(annotations, String(item.id))).length;

  const save = async (patch, message) => {
    if (saving) return;
    setSaving(true); setStatus({ type: '', text: 'Saving…' });
    const evidence_matrix = withSourceAnnotation(project.evidence_matrix, id, patch);
    try {
      const result = await base44.entities.Project.updateIfUnchanged(project.id, { evidence_matrix }, project.updated_date, ownerId);
      if (!hasEvidenceMatrixSaveReceipt(result, project.id, evidence_matrix)) throw new Error('unverified');
      if (!alive.current) return;
      onProjectSaved(result);
      if ('note' in patch) setDrafts(current => (current[id] === patch.note ? Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)) : current));
      setStatus({ type: '', text: message });
    } catch {
      if (alive.current) setStatus({ type: 'error', text: 'Not saved. Your text is still here. Reload the project and try again.' });
    } finally {
      if (alive.current) setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(citationText(paper));
      setStatus({ type: '', text: 'Citation copied. Check it against the original.' });
    } catch {
      setStatus({ type: 'error', text: 'Your browser did not allow copying.' });
    }
  };

  return (
    <section className="src-desk" aria-labelledby="sources-title">
      <div className="src-list">
        <h2 id="sources-title">Sources</h2>
        <p>{checked} of {papers.length} checked</p>
        <ul>
          {papers.map(item => {
            const mark = SOURCE_STANCES.find(option => option.id === sourceStance(annotations, String(item.id)));
            return (
              <li key={item.id}>
                <button type="button" aria-current={String(item.id) === id ? 'true' : undefined} onClick={() => { setSelectedId(String(item.id)); setStatus({ type: '', text: '' }); }}>
                  <strong>{item.title || 'Untitled paper'}</strong>
                  <span>{[item.authors, item.year].filter(Boolean).join(', ')}</span>
                  <em data-stance={mark?.id || 'none'}>{mark?.label || 'To check'}</em>
                </button>
              </li>
            );
          })}
        </ul>
        {searchLinks}
      </div>

      <article className="src-read" aria-label="Selected source">
        <div className="src-links">
          {url && <a className="src-button" href={url} target="_blank" rel="noreferrer noopener"><ExternalLink size={16} aria-hidden="true" /> Open original</a>}
          <button type="button" className="src-button" onClick={copy}><Copy size={16} aria-hidden="true" /> Copy citation</button>
        </div>
        <h3>{paper.title || 'Untitled paper'}</h3>
        <p className="src-meta">{[paper.authors, paper.year, paper.doi && `DOI ${paper.doi}`].filter(Boolean).join(' · ')}</p>
        <h4>Abstract</h4>
        <p className="src-abstract">{paper.summary || 'No abstract was saved with this record. Open the original to read it.'}</p>
        <PaperSummary key={id} paper={paper} projectId={project.id} />
      </article>

      <div className="src-notes">
        <fieldset disabled={saving}>
          <legend>How does it relate to your question?</legend>
          <div className="src-stances">
            {SOURCE_STANCES.map(option => (
              <button key={option.id} type="button" data-stance={option.id} aria-pressed={stance === option.id}
                onClick={() => save({ stance: stance === option.id ? '' : option.id, note }, 'Saved.')}>{option.label}</button>
            ))}
          </div>
        </fieldset>
        <label htmlFor="source-note">Your note on this source</label>
        <textarea id="source-note" rows={8} maxLength={2000} value={note} placeholder="What did you notice? What needs checking?"
          onChange={event => { const value = event.target.value; setDrafts(current => ({ ...current, [id]: value })); }} />
        <button type="button" className="src-button is-primary" disabled={saving || note === (saved.note ?? '')} onClick={() => save({ note }, 'Note saved.')}>Save note</button>
        <p role="status" className={status.type === 'error' ? 'src-error' : 'src-status'}>{status.text}</p>
        <p className="src-status">These are your own judgements. They do not verify a study.</p>
      </div>
    </section>
  );
}
