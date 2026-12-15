import { useState } from 'react';
import { buildReviewResultMatrix } from '@/lib/literature-review-result-matrix.mjs';

const PAGE_SIZE=20;
export default function ReviewResultMatrix({protocol,papers,onExport}) {
  const matrix=buildReviewResultMatrix(protocol,papers);
  const [offset,setOffset]=useState(0);
  const start=matrix.available ? Math.min(offset,Math.max(0,Math.ceil(matrix.rows.length/PAGE_SIZE)-1)*PAGE_SIZE) : 0;
  return <section className="mb-6 rounded-xl border border-border bg-card p-5" aria-labelledby="review-result-matrix">
    <h2 id="review-result-matrix" className="text-base font-semibold">Extracted evidence matrix</h2>
    <p className="mt-1 text-xs text-muted-foreground">Current editor, including unsaved edits. Each row represents one researcher-recorded result, not a unique study or a pooled estimate.</p>
    {!matrix.available ? <p role="status" className="mt-3 text-sm text-muted-foreground">{matrix.reason} Evidence matrix unavailable.</p> : <>
      <p className="mt-3 text-sm">{matrix.publicationsWithExtraction} of {matrix.fullTextIncluded} full-text-included publications have complete extractions · {matrix.rows.length} recorded results.</p>
      {matrix.rows.length>0 ? <>
        <div className="mt-3 overflow-x-auto"><table className="w-full border-collapse text-left text-xs"><caption className="sr-only">Researcher-transcribed extracted results</caption><thead><tr>{['Publication','Outcome / timepoint / comparison','Reported result','Source location'].map(label=><th key={label} scope="col" className="border-b border-border p-2 align-top">{label}</th>)}</tr></thead><tbody>
          {matrix.rows.slice(start,start+PAGE_SIZE).map(row=><tr key={JSON.stringify([row.paper_id,row.result_number])} className="border-b border-border"><th scope="row" className="min-w-40 p-2 align-top font-medium break-words">{row.title||row.paper_id}<span className="block font-normal text-muted-foreground">Result {row.result_number}{row.doi?' · '+row.doi:''}</span></th><td className="min-w-40 p-2 align-top break-words">{row.outcome}<span className="block text-muted-foreground">{row.timepoint} · {row.comparison}</span></td><td className="min-w-48 whitespace-pre-wrap p-2 align-top break-words">{row.reported_result}</td><td className="min-w-32 p-2 align-top break-words">{row.source_location}</td></tr>)}
        </tbody></table></div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <button type="button" disabled={start===0} onClick={()=>setOffset(Math.max(0,start-PAGE_SIZE))} className="min-h-10 rounded-lg border border-border px-3 disabled:opacity-50">Previous</button>
          <span>{start+1}–{Math.min(start+PAGE_SIZE,matrix.rows.length)} of {matrix.rows.length}</span>
          <button type="button" disabled={start+PAGE_SIZE>=matrix.rows.length} onClick={()=>setOffset(start+PAGE_SIZE)} className="min-h-10 rounded-lg border border-border px-3 disabled:opacity-50">Next</button>
          <button type="button" onClick={onExport} className="min-h-10 rounded-lg border border-border px-3 font-semibold">Export extracted results CSV</button>
        </div>
      </> : <p className="mt-2 text-xs text-muted-foreground">Record results after full-text inclusion to populate this matrix.</p>}
      <p className="mt-3 text-xs text-muted-foreground">{matrix.limitation} Export includes study design and population.</p>
    </>}
  </section>;
}
