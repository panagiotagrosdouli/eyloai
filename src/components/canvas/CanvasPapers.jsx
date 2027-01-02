import { useMemo, useState } from 'react';
import { FilePlus2 } from 'lucide-react';
import { fill } from '@/lib/pdf-copy.mjs';
import { access, relevance } from '@/lib/canvas-synthesis.mjs';

const FIRST_ROWS = 7;

/** Step one. Why a paper matches, where it comes from and what can be read. */
export default function CanvasPapers({ copy, papers, chosen, pdfs, query, hidden, busy, notice, searched, onQuery, onSearch, onToggle, onRead, onFiles, readingId, signInHref, SignIn }) {
  const [sort, setSort] = useState('relevance');
  const [openOnly, setOpenOnly] = useState(false);
  const [all, setAll] = useState(false);
  const rows = useMemo(() => papers.map(paper => ({ paper, match: relevance(paper, query), access: access(paper, pdfs[paper.id]) }))
    .filter(row => !openOnly || row.access === 'open' || row.access === 'pdf' || chosen.includes(row.paper.id))
    .sort((a, b) => sort === 'year' ? (Number(b.paper.year) || 0) - (Number(a.paper.year) || 0) : sort === 'citations' ? (b.paper.cited_by_count || 0) - (a.paper.cited_by_count || 0) : b.match.score - a.match.score),
  [papers, query, pdfs, openOnly, sort, chosen]);

  const visible = all ? rows : rows.filter((row, index) => index < FIRST_ROWS || chosen.includes(row.paper.id));

  return <section id="canvas-papers" className="canvas-papers" aria-labelledby="canvas-papers-title">
    <div className="canvas-head"><h2 id="canvas-papers-title">{copy.papers}</h2>{chosen.length > 0 && <span>{fill(copy.chosen, { n: chosen.length })}</span>}</div>
    {(papers.length > 0 || searched) && <form className="canvas-refine" onSubmit={event => { event.preventDefault(); onSearch(); }}>
      <label htmlFor="canvas-query">{copy.searchedFor}</label>
      <div><input id="canvas-query" value={query} maxLength={300} onChange={event => onQuery(event.target.value)} /><button type="submit" disabled={busy || !query.trim()}>{copy.searchAgain}</button></div>
    </form>}
    {papers.length > 1 && <div className="canvas-filters">
      <label>{copy.sort}<select value={sort} onChange={event => setSort(event.target.value)}><option value="relevance">{copy.byRelevance}</option><option value="year">{copy.byYear}</option><option value="citations">{copy.byCitations}</option></select></label>
      <label className="canvas-check"><input type="checkbox" checked={openOnly} onChange={event => setOpenOnly(event.target.checked)} />{copy.openOnly}</label>
    </div>}
    {notice && <p className="canvas-note" role="status">{notice}</p>}
    {!rows.length && !busy && <p className="canvas-empty">{papers.length ? copy.filtered : searched ? copy.noResults : copy.emptyPapers}</p>}
    <ul className="canvas-paper-list">
      {visible.map(({ paper, match, access: kind }) => <li key={paper.id} data-chosen={chosen.includes(paper.id)} data-reading={readingId === paper.id}>
        <input type="checkbox" id={`paper-${paper.id}`} checked={chosen.includes(paper.id)} onChange={() => onToggle(paper.id)} aria-label={fill(copy.choose, { name: paper.title })} />
        <div>
          <label htmlFor={`paper-${paper.id}`} translate="no">{paper.title}</label>
          <p translate="no">{[String(paper.authors || '').split(/[,;]/)[0], paper.year, paper.journal || paper.venue].filter(Boolean).join(', ')}</p>
          {(paper.is_retracted === true || paper.publication_status === 'retracted') && <p className="canvas-warning">{copy.retracted}</p>}
          {match.matched.length + match.missing.length > 0 && <p className="canvas-match"><meter min={0} max={100} value={match.score} aria-hidden="true" /><span title={match.missing.length ? fill(copy.missing, { words: match.missing.join(', ') }) : undefined}>{fill(copy.relevance, { a: match.matched.length, b: match.matched.length + match.missing.length })}</span></p>}
          <p className="canvas-facts"><span data-access={kind}>{copy.access[kind]}</span>{(paper.source_index || paper.source) && <span translate="no">{paper.source_index === 'Your file' ? copy.yourFile : paper.source_index || paper.source}</span>}<button type="button" onClick={() => onRead(paper.id)}>{copy.read}</button></p>
        </div>
      </li>)}
    </ul>
    {visible.length < rows.length && <button type="button" className="canvas-link" onClick={() => setAll(true)}>{fill(copy.showAll, { n: rows.length })}</button>}
    {hidden > 0 && <p className="canvas-note">{fill(copy.guestLimit, { a: papers.length, b: papers.length + hidden })} <SignIn to={signInHref}>{copy.signIn}</SignIn></p>}
    <label className="canvas-add"><FilePlus2 size={18} aria-hidden="true" /><span>{copy.add}</span>
      <input type="file" multiple accept="application/pdf,.pdf,.ris,.bib,.json" disabled={busy} onChange={event => { onFiles([...event.target.files]); event.target.value = ''; }} /></label>
    <p className="canvas-hint">{copy.addHint}{signInHref && ` ${copy.guestPdf}`}</p>
  </section>;
}
