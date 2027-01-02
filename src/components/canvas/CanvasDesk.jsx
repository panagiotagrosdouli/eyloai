import { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import EvidenceTable from '@/components/discovery/EvidenceTable';
import PdfPage from '@/components/documents/PdfPage';
import { markQuote } from '@/lib/canvas-synthesis.mjs';
import { CITATION_STYLES, compileManuscript } from '@/lib/paper-citations.mjs';
import { peopleOfPapers } from '@/lib/paper-people.mjs';
import { fill } from '@/lib/pdf-copy.mjs';

function Source({ copy, paper, pdf, focus, onPage, onAddPdf, onRemovePdf, busy }) {
  if (!paper) return <p className="canvas-empty">{copy.noSource}</p>;
  const [before, marked, after] = markQuote(paper.summary, focus.page ? '' : focus.quote);
  const link = /^https?:\/\//i.test(paper.url || '') ? paper.url : paper.doi ? `https://doi.org/${String(paper.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')}` : '';
  return <article className="canvas-source">
    <h3 translate="no">{paper.title}</h3>
    <p className="canvas-hint" translate="no">{[paper.authors, paper.year, paper.journal || paper.venue].filter(Boolean).join(', ')}</p>
    <div className="canvas-actions">
      {link && <a className="canvas-quiet" href={link} target="_blank" rel="noreferrer">{copy.original}</a>}
      {pdf ? <button type="button" className="canvas-quiet" onClick={onRemovePdf}>{copy.removePdf}</button>
        : <label className="canvas-quiet canvas-file">{copy.addPdf}<input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={event => { if (event.target.files[0]) onAddPdf(event.target.files[0]); event.target.value = ''; }} /></label>}
    </div>
    {pdf ? <PdfPage document={pdf} page={focus.page || 1} quote={focus.quote} onPage={onPage} copy={copy.viewer} follow /> : <>
      {focus.page > 0 && <div className="canvas-warning"><p>{fill(copy.pdfMissing, { n: focus.page })}</p><blockquote translate="no">{focus.quote}</blockquote></div>}
      <h4>{copy.abstract}</h4>
      {paper.summary ? <p translate="no" className="canvas-abstract">{before}{marked && <mark>{marked}</mark>}{after}</p> : <p className="canvas-empty">{copy.noAbstract}</p>}
    </>}
  </article>;
}

function DraftText({ draft, papers, style, copy, onShow }) {
  const compiled = useMemo(() => {
    // Each citation stays a link to its source; exports use the same compiled text.
    const linked = draft.replace(/\[(@[a-z0-9-]+)(?:,\s*([^\];]+))?[^\]]*\]/gi, (whole, key, page) => `[${whole}](#source-${key.slice(-8)}-${/^\d+$/.test(page || '') ? page : 0})`);
    return { ...compileManuscript(draft, papers, style), linked: compileManuscript(linked, papers, style).text };
  }, [draft, papers, style]);
  return <div className="canvas-draft-text" translate="no">
    <ReactMarkdown components={{ a: ({ href, children }) => {
      const source = /^#source-([a-z0-9]{8})-(\d+)$/i.exec(href || '');
      return source ? <button type="button" onClick={() => onShow({ paperId: source[1], page: Number(source[2]), quote: '' })}>{children}</button> : <a href={href} target="_blank" rel="noreferrer">{children}</a>;
    } }}>{compiled.linked}</ReactMarkdown>
    {compiled.references.length > 0 && <><h2 translate="yes">{copy.references}</h2><ol className="canvas-references" data-numbered={compiled.references[0].number !== null}>{compiled.references.map(item => <li key={item.key}><ReactMarkdown components={{ p: 'span' }}>{item.text}</ReactMarkdown></li>)}</ol></>}
    {compiled.unresolved.length > 0 && <p className="canvas-warning">{fill(copy.unresolved, { keys: compiled.unresolved.join(', ') })}</p>}
  </div>;
}

/** Who wrote the papers on this canvas; people with more of them come first. */
function People({ papers, copy, onShow }) {
  const people = useMemo(() => peopleOfPapers(papers, 20), [papers]);
  if (!people.length) return <p className="canvas-empty">{papers.length ? copy.noPeople : copy.peopleFirst}</p>;
  return <><p className="canvas-hint">{copy.peopleNote}</p><ul className="canvas-people">{people.map(person => <li key={person.id}>
    <h3 translate="no">{person.name}</h3>
    {person.institution && <p translate="no" className="canvas-hint">{person.institution}</p>}
    <ul>{person.papers.map(item => { const paper = papers.find(entry => entry.title === item.title); return paper && <li key={paper.id}><button type="button" translate="no" onClick={() => onShow({ paperId: paper.id, page: 0, quote: '' })}>{paper.title}{paper.year ? ` (${paper.year})` : ''}</button></li>; })}</ul>
    <a href={person.profile_url} target="_blank" rel="noreferrer">{copy.profile}</a>
  </li>)}</ul></>;
}

/** The middle of the canvas: one source, all sources, or the text being written. */
export default function CanvasDesk({ copy, view, onView, papers, chosen, pdfs, focus, query, draft, editing, previous, style, canDraft, busy, onEditing, onDraft, onWrite, onRestore, onStyle, onShow, onPage, onAddPdf, onRemovePdf }) {
  const chosenPapers = useMemo(() => papers.filter(paper => chosen.includes(paper.id)), [papers, chosen]);
  const paper = papers.find(item => item.id === focus?.paperId);
  return <section id="canvas-desk" className="canvas-desk" aria-label={copy.views}>
    <div className="canvas-views" role="group" aria-label={copy.views}>
      {['source', 'compare', 'people', 'draft'].map(name => <button key={name} type="button" aria-pressed={view === name} onClick={() => onView(name)}>{copy[name]}</button>)}
    </div>
    {view === 'source' && <Source copy={copy} paper={paper} pdf={pdfs[paper?.id]} focus={focus || { page: 0, quote: '' }} busy={busy} onPage={onPage} onAddPdf={file => onAddPdf(file, paper)} onRemovePdf={() => onRemovePdf(paper.id)} />}
    {view === 'compare' && (chosenPapers.length ? <EvidenceTable papers={chosenPapers} query={query} /> : <p className="canvas-empty">{copy.compareEmpty}</p>)}
    {view === 'people' && <People papers={papers} copy={copy} onShow={onShow} />}
    {view === 'draft' && (draft ? <>
      <div className="canvas-actions canvas-draft-tools">
        <div className="canvas-toggle" role="group" aria-label={copy.draft}><button type="button" aria-pressed={!editing} onClick={() => onEditing(false)}>{copy.readView}</button><button type="button" aria-pressed={editing} onClick={() => onEditing(true)}>{copy.editView}</button></div>
        <label>{copy.style}<select value={style} onChange={event => onStyle(event.target.value)}>{CITATION_STYLES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        {canDraft && <button type="button" className="canvas-quiet" onClick={onWrite}>{copy.remakeDraft}</button>}
        {previous && <button type="button" className="canvas-quiet" onClick={onRestore}>{copy.restore}</button>}
      </div>
      {editing ? <textarea className="canvas-editor" aria-label={copy.draftLabel} value={draft} maxLength={60000} onChange={event => onDraft(event.target.value)} /> : <DraftText draft={draft} papers={papers} style={style} copy={copy} onShow={onShow} />}
    </> : <div className="canvas-empty"><p>{canDraft ? copy.draftReady : copy.draftEmpty}</p>{canDraft && <button type="button" className="canvas-main" onClick={onWrite}>{copy.makeDraft}</button>}</div>)}
  </section>;
}
