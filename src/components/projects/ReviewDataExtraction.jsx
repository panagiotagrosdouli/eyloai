import { EXTRACTION_STUDY_FIELDS, EXTRACTION_RESULT_FIELDS, EXTRACTION_RESULT_LIMIT } from '@/lib/literature-review-extraction.mjs';

const studyLabels = {study_design:'Study design', population:'Population and sample'};
const resultLabels = {outcome:'Outcome or result',timepoint:'Timepoint',comparison:'Comparison or analysis group',reported_result:'Reported result (as stated in source)',source_location:'Source location (page, table, figure or section)'};
const blankResult = () => Object.fromEntries(Object.keys(EXTRACTION_RESULT_FIELDS).map(key=>[key,'']));

export default function ReviewDataExtraction({value, canStart, onChange}) {
  const results = Array.isArray(value?.results) ? value.results : [];
  return <section className="space-y-3 border-t border-border pt-3" aria-label="Research data extraction">
    <h4 className="text-sm font-semibold">Research data extraction</h4>
    <p className="text-xs text-muted-foreground">Transcribe reported results with source locations after reading the full text. Use an explicit “not reported” or “not applicable” when appropriate; do not invent missing information. Values are not independently verified or automatically pooled.</p>
    {!value ? <button type="button" disabled={!canStart} onClick={()=>onChange({study_design:'',population:'',results:[blankResult()]})} className="min-h-11 rounded-lg border border-border px-3 text-sm disabled:opacity-50">Add data extraction</button> : <>
      {Object.entries(studyLabels).map(([key,label])=><label key={key} className="block text-xs font-medium">{label}<textarea rows={2} maxLength={EXTRACTION_STUDY_FIELDS[key]} value={value[key] || ''} onChange={event=>onChange({...value,[key]:event.target.value})} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"/></label>)}
      {results.map((result,index)=><div key={index} className="space-y-2 rounded-lg border border-border p-3"><h5 className="text-sm font-medium">Extracted result {index+1}</h5>
        {Object.entries(resultLabels).map(([key,label])=><label key={key} className="block text-xs font-medium">{label}<textarea rows={key==='reported_result'?4:2} maxLength={EXTRACTION_RESULT_FIELDS[key]} value={result?.[key] || ''} onChange={event=>onChange({...value,results:results.map((entry,i)=>i===index?{...entry,[key]:event.target.value}:entry)})} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"/></label>)}
        <button type="button" onClick={()=>{if(window.confirm('Remove this extracted result?'))onChange({...value,results:results.filter((_,i)=>i!==index)});}} className="min-h-11 rounded-lg border border-border px-3 text-sm">Remove result</button>
      </div>)}
      <div className="flex flex-wrap gap-2"><button type="button" disabled={results.length>=EXTRACTION_RESULT_LIMIT} onClick={()=>onChange({...value,results:[...results,blankResult()]})} className="min-h-11 rounded-lg border border-border px-3 text-sm disabled:opacity-50">Add result</button><button type="button" onClick={()=>{if(window.confirm('Remove this entire researcher-authored extraction?'))onChange(null);}} className="min-h-11 rounded-lg border border-border px-3 text-sm">Remove extraction</button></div>
      <p className="text-xs text-muted-foreground">All fields and at least one result are required to save or export. Remove extraction before changing full-text eligibility. Up to 10 results per publication.</p>
    </>}
  </section>;
}
