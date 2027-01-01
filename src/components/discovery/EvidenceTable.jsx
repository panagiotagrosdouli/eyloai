import React, { useEffect, useId, useMemo, useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import { fetchMissingAbstracts } from '@/lib/eyra-api';
import { normalizeDoi } from '@/lib/citation-verification.mjs';
import { designCounts, evidenceCsv, evidenceRows } from '@/lib/evidence-snapshot.mjs';
import './evidence-table.css';

const FIRST_ROWS = 8;
const safeUrl = url => /^https?:\/\//i.test(String(url || '')) ? url : '';

/** Every study side by side: design, sample and finding, each traceable to its own sentence. */
export default function EvidenceTable({ papers, query = '' }) {
  const id = useId();
  const [design, setDesign] = useState('');
  const [open, setOpen] = useState('');
  const [all, setAll] = useState(false);
  const [abstracts, setAbstracts] = useState(() => new Map());
  // The table shows at once; abstracts other indexes left out arrive when they can.
  useEffect(() => {
    const controller = new AbortController();
    fetchMissingAbstracts(papers, { signal: controller.signal })
      .then(found => { if (!controller.signal.aborted && found.size) setAbstracts(previous => new Map([...previous, ...found])); })
      .catch(() => {});
    return () => controller.abort();
  }, [papers]);
  const rows = useMemo(() => evidenceRows((papers || []).map(paper => {
    const summary = String(paper?.summary || '').trim() ? '' : abstracts.get(normalizeDoi(paper?.doi));
    return summary ? { ...paper, summary, summary_source: 'Europe PMC' } : paper;
  })), [papers, abstracts]);
  const counts = useMemo(() => designCounts(rows), [rows]);
  if (!rows.length) return null;

  const chosen = counts.some(([label]) => label === design) ? design : '';
  const matching = chosen ? rows.filter(row => (row.design?.value || 'Not found') === chosen) : rows;
  const visible = all ? matching : matching.slice(0, FIRST_ROWS);

  const download = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF', evidenceCsv(matching)], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'eylo-evidence-table.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="evidence-table" aria-labelledby={`${id}-title`}>
      <div className="evidence-table-head">
        <div>
          <h2 id={`${id}-title`}>The studies, side by side</h2>
          <p>Design and sample read from each abstract, findings quoted word for word. No AI is used here.</p>
        </div>
        <button type="button" onClick={download}><Download size={18} aria-hidden="true" /> Download table</button>
      </div>
      <div className="evidence-table-filters" role="group" aria-label="Filter by study design">
        <button type="button" aria-pressed={!chosen} onClick={() => setDesign('')}>All <span>{rows.length}</span></button>
        {counts.map(([label, count]) => (
          <button key={label} type="button" aria-pressed={chosen === label} onClick={() => setDesign(label)}>{label} <span>{count}</span></button>
        ))}
      </div>
      <table>
        <caption className="sr-only">Study design, sample and finding for {matching.length} papers{query ? ` about ${query}` : ''}</caption>
        <thead><tr><th scope="col">Study</th><th scope="col">Design</th><th scope="col">Sample</th><th scope="col">Finding, in the authors’ words</th></tr></thead>
        <tbody>
          {visible.map(({ key, paper, hasAbstract, design: found, sample, finding }, index) => {
            const url = safeUrl(paper.url);
            const missing = <span className="is-missing">{hasAbstract ? 'Not found in the abstract' : 'No abstract available'}</span>;
            const retracted = paper.is_retracted === true || paper.publication_status === 'retracted';
            const expanded = open === key;
            return (
              <React.Fragment key={key}>
                <tr>
                  <th scope="row">
                    {url ? <a href={url} target="_blank" rel="noopener noreferrer">{paper.title}<span className="sr-only"> (opens the original record)</span></a> : paper.title}
                    <small>{[paper.authors, paper.year].filter(Boolean).join(', ')}</small>
                    {retracted && <strong className="is-retracted">Retracted, do not rely on it</strong>}
                  </th>
                  <td data-label="Design">{found ? <b>{found.value}</b> : missing}</td>
                  <td data-label="Sample">{sample ? sample.value : missing}</td>
                  <td data-label="Finding">
                    {finding ? <q>{finding.quote}</q> : missing}
                    {(found || sample) && (
                      <button type="button" aria-expanded={expanded} aria-controls={expanded ? `${id}-${index}` : undefined} onClick={() => setOpen(expanded ? '' : key)}>
                        Where this comes from <ChevronDown size={16} aria-hidden="true" />
                      </button>
                    )}
                  </td>
                </tr>
                {expanded && (
                  <tr id={`${id}-${index}`} className="is-source">
                    <td colSpan={4}>
                      <dl>
                        {found && <div><dt>Design: {found.value}</dt><dd>{found.quote}</dd></div>}
                        {paper.summary_source === 'Europe PMC' && <div><dt>Abstract</dt><dd>From Europe PMC</dd></div>}
                        {sample && <div><dt>Sample: {sample.value}</dt><dd>{sample.quote}</dd></div>}
                      </dl>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
      {matching.length > FIRST_ROWS && <button type="button" className="evidence-table-more" onClick={() => setAll(value => !value)}>{all ? 'Show fewer studies' : `Show all ${matching.length} studies`}</button>}
      <p className="evidence-table-note">Read by fixed rules, so a field can be missing or wrong. Open the original study before you rely on it.</p>
    </section>
  );
}
