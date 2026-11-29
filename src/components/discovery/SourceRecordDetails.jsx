import { useState } from 'react';
import { ExternalLink } from 'lucide-react';

/** @param {{record: any, label?: string, url?: string, sourceLabel?: string}} props */
export default function SourceRecordDetails({ record, label = 'View details in EYLO', url, sourceLabel }) {
  const [expanded, setExpanded] = useState(false);
  const fields = [
    ['Organization', record.organization || record.institution || record.agency],
    ['Location', record.country],
    ['Source', record.source],
    ['Published', record.published_at || record.year],
    ['Authors', Array.isArray(record.authors) ? record.authors.filter(author => typeof author === 'string').join(', ') : record.authors],
    ['DOI', record.doi],
    ['Work arrangement', record.work_arrangement],
    ['Deadline', record.deadline],
    ['Funding', record.amount],
    ['Eligibility', record.eligibility],
    ['Research topics', record.research_areas],
    ['Indexed works', record.works_count],
    ['Citations', record.citation_count ?? record.cited_by_count],
  ].filter(([, value]) => typeof value === 'number' || (typeof value === 'string' && value.trim()));
  const description = record.description || record.abstract || record.summary || record.biography;
  let sourceUrl;
  try {
    const parsed = new URL(url || record.source_url || record.profile_url || record.url);
    if (['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password) sourceUrl = parsed.href;
  } catch { /* No valid source URL. */ }
  return (
    <details onToggle={event => setExpanded(event.currentTarget.open)} className="mt-3 w-full rounded-xl border border-border bg-card p-3 text-sm">
      <summary className="cursor-pointer font-semibold text-primary">{label}</summary>
      {expanded && <div className="mt-3 space-y-3">
        <h4 className="font-semibold text-foreground">{record.title || record.name}</h4>
        <dl className="space-y-1 text-xs text-muted-foreground">
          {fields.map(([key, value]) => <div key={key}><dt className="inline font-semibold">{key}: </dt><dd className="inline break-words">{value}</dd></div>)}
        </dl>
        {typeof description === 'string' && description.trim() ? <p className="whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{description}</p> : <p className="text-xs text-muted-foreground">No additional description was provided by the retrieved record.</p>}
        <p className="text-xs text-muted-foreground">Retrieved metadata only. Check the official source for current terms and complete information.</p>
        {sourceUrl && <a href={sourceUrl} aria-label={sourceLabel || `Open original source for ${record.title || record.name || "this record"}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-xs font-medium text-primary underline">Open original source <ExternalLink size={12} aria-hidden="true" /></a>}
      </div>}
    </details>
  );
}
