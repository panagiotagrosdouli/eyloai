import { useState } from 'react';
import { ArrowLeftRight, Check, CircleDashed, CircleHelp, Loader2, X } from 'lucide-react';
import { fill } from '@/lib/pdf-copy.mjs';
import { citationAuthors } from '@/lib/paper-citations.mjs';
import { MAX_SOURCES } from '@/lib/canvas-synthesis.mjs';

const ICON = { supported: Check, partial: CircleDashed, conflicting: ArrowLeftRight, insufficient: CircleHelp };
export const shortName = paper => [citationAuthors(paper)[0]?.family || String(paper.title || '').split(/\s+/).slice(0, 4).join(' '), paper.year].filter(Boolean).join(' ');

/** One statement: its status, and each quotation as a door to its source. */
export function Claim({ claim, papers, copy, focus, onShow, onRemove = null, children = null }) {
  const Icon = ICON[claim.status];
  return <li className="canvas-claim" data-status={claim.status}>
    <p className="canvas-status"><Icon size={15} aria-hidden="true" />{copy.status[claim.status]}{onRemove && <button type="button" onClick={onRemove} aria-label={`${copy.remove}: ${claim.text}`} title={copy.remove}><X size={15} aria-hidden="true" /></button>}</p>
    <p translate="no" className="canvas-claim-text">{claim.text}</p>
    {claim.stray && <p className="canvas-warning">{fill(copy.strayNumbers, { n: claim.stray.join(', ') })}</p>}
    {!claim.evidence.length && <p className="canvas-hint">{copy.noQuote}</p>}
    {claim.evidence.map((entry, index) => {
      const paper = papers.find(item => item.id === entry.paperId);
      if (!paper) return null;
      const name = shortName(paper);
      return <button key={index} type="button" className="canvas-evidence" data-relation={entry.relation} aria-pressed={focus?.paperId === entry.paperId && focus?.quote === entry.quote} aria-label={`${fill(copy.showSource, { name })}: ${entry.quote}`} onClick={() => onShow(entry)}>
        <q translate="no">{entry.quote}</q>
        <span translate="no">{name}{entry.page ? `, ${fill(copy.page, { n: entry.page })}` : ''}{entry.relation === 'contradicts' ? ` (${copy.against})` : ''}</span>
      </button>;
    })}
    {children}
  </li>;
}

/** Steps two and three: what the chosen papers say, what they leave open, and questions to them. */
export default function CanvasReview({ copy, papers, chosenCount, readable, synthesis, answers, stale, busy, error, focus, onBuild, onStop, onShow, onRemove, onAsk, onAdd, signInHref, SignIn }) {
  const [request, setRequest] = useState('');
  const working = busy === 'review' || busy === 'ask';
  const props = { papers, copy, focus, onShow };
  return <section id="canvas-review" className="canvas-review" aria-labelledby="canvas-review-title">
    <div className="canvas-head"><h2 id="canvas-review-title">{copy.review}</h2><img src={`${import.meta.env.BASE_URL}brand/eyra-identity-light.webp`} alt="EYRA" width="96" height="32" /></div>
    {!chosenCount ? <p className="canvas-empty">{copy.chooseFirst}</p> : signInHref ? <div className="canvas-signin"><p>{copy.signInReview}</p><SignIn to={signInHref} className="canvas-main">{copy.signIn}</SignIn></div> : <>
      <p className="canvas-hint">{readable ? fill(copy.eyraReads, { a: readable, b: chosenCount }) : copy.nothingToRead}{readable > 0 && readable < chosenCount && ` ${fill(copy.eyraSkips, { n: MAX_SOURCES })}`}</p>
      {stale && <p className="canvas-warning" role="status">{copy.stale}</p>}
      <div className="canvas-actions">
        <button type="button" className={synthesis && !stale ? 'canvas-quiet' : 'canvas-main'} disabled={Boolean(busy) || !readable} onClick={onBuild}>{busy === 'review' && <Loader2 size={17} aria-hidden="true" />}{busy === 'review' ? copy.building : synthesis ? copy.rebuild : copy.build}</button>
        {working ? <button type="button" className="canvas-quiet" onClick={onStop}>{copy.stop}</button> : <span className="canvas-hint">{copy.action}</span>}
      </div>
    </>}
    {error && <p role="alert" className="canvas-error">{error}</p>}
    <div aria-live="polite">
      {synthesis && !synthesis.themes.length && !busy && <p className="canvas-empty">{copy.nothingFound}</p>}
      {synthesis?.themes.map((theme, themeIndex) => <div key={themeIndex} className="canvas-theme"><h3 translate="no">{theme.title}</h3>
        <ul>{theme.claims.map((claim, index) => <Claim key={`${index}-${claim.text}`} claim={claim} {...props} onRemove={() => onRemove(themeIndex, index)} />)}</ul></div>)}
      {synthesis?.gaps.length > 0 && <div className="canvas-theme canvas-gaps"><h3>{copy.gaps}</h3><p className="canvas-hint">{copy.gapNote}</p>
        <ul>{synthesis.gaps.map((gap, index) => <li key={index}><span translate="no">{gap.text}</span> {gap.paperIds.map(id => papers.find(paper => paper.id === id)).filter(Boolean).map(paper => <button key={paper.id} type="button" translate="no" onClick={() => onShow({ paperId: paper.id, quote: '', page: 0 })}>{shortName(paper)}</button>)}</li>)}</ul></div>}
    </div>
    {!signInHref && readable > 0 && <form className="canvas-ask" onSubmit={async event => { event.preventDefault(); if (request.trim() && await onAsk(request.trim())) setRequest(''); }}>
      <label htmlFor="canvas-ask">{copy.ask}</label>
      <textarea id="canvas-ask" rows={2} maxLength={800} value={request} placeholder={copy.askHint} onChange={event => setRequest(event.target.value)} />
      <button type="submit" className="canvas-quiet" disabled={Boolean(busy) || !request.trim()}>{busy === 'ask' && <Loader2 size={17} aria-hidden="true" />}{busy === 'ask' ? copy.asking : copy.askButton}</button>
    </form>}
    {answers.length > 0 && <div className="canvas-theme"><h3>{copy.yourQuestions}</h3>{[...answers].reverse().map((answer, index) => <div key={answers.length - index} className="canvas-answer"><p translate="no">{answer.request}</p>
      {answer.claims.length ? <ul>{answer.claims.map((claim, position) => {
        const added = synthesis?.themes.some(theme => theme.claims.some(item => item.text === claim.text));
        return <Claim key={position} claim={claim} {...props}>{claim.status !== 'insufficient' && <button type="button" className="canvas-link" disabled={added} onClick={() => onAdd(answer.request, claim)}>{added ? copy.added : copy.addToReview}</button>}</Claim>;
      })}</ul> : <p className="canvas-empty">{copy.noAnswer}</p>}</div>)}</div>}
  </section>;
}
