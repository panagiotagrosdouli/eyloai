import React from 'react';
import { Link } from 'react-router-dom';
import useUniversalSearch from '@/hooks/useUniversalSearch';

/** What the signed-in person already has on the topic they are searching. */
export default function SavedMatches({ query }) {
  const { results, groups } = useUniversalSearch(query);
  if (!results.length) return null;
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  return <section aria-label="Already in your EYLO" className="mb-6 rounded-2xl border border-border bg-card p-4 sm:p-5">
    <h2 className="text-sm font-semibold">Already in your EYLO</h2>
    <ul className="mt-2 divide-y divide-border/70">
      {results.slice(0, 3).map(result => <li key={`${result.type}-${result.id}`}>
        <Link to={result.route} className="flex min-h-11 items-center justify-between gap-4 text-sm hover:text-primary"><span className="min-w-0 truncate font-medium">{result.title || result.name || result.front}</span><span className="shrink-0 text-xs text-muted-foreground">{result.label}</span></Link>
      </li>)}
    </ul>
    {total > 3 && <Link to={`/workspace/search?q=${encodeURIComponent(query)}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">See all</Link>}
  </section>;
}
