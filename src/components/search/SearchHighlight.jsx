import React from 'react';
import { normalizeUniversalText, tokenizeUniversal } from '@/lib/universal-search-domain.mjs';

export default function SearchHighlight({ text, query, className = '' }) {
  const value = String(text ?? '');
  const tokens = tokenizeUniversal(query).filter(token => token.length > 1);
  if (!value || !tokens.length) return <span className={className}>{value}</span>;
  const normalized = normalizeUniversalText(value);
  const mapping = [];
  Array.from(value).forEach((character, index) => {
    const normalizedCharacter = normalizeUniversalText(character);
    for (let offset = 0; offset < normalizedCharacter.length; offset += 1) mapping.push(index);
  });
  const ranges = [];
  tokens.forEach(token => {
    let start = normalized.indexOf(token);
    while (start >= 0) {
      const end = start + token.length;
      ranges.push([mapping[start] ?? 0, (mapping[end - 1] ?? value.length - 1) + 1]);
      start = normalized.indexOf(token, start + token.length);
    }
  });
  const merged = ranges.sort((left, right) => left[0] - right[0]).reduce((acc, range) => {
    const previous = acc.at(-1);
    if (previous && range[0] <= previous[1]) previous[1] = Math.max(previous[1], range[1]);
    else acc.push(range);
    return acc;
  }, []);
  const pieces = [];
  let cursor = 0;
  merged.forEach(([start, end], index) => {
    if (start > cursor) pieces.push(<React.Fragment key={`text-${index}`}>{value.slice(cursor, start)}</React.Fragment>);
    pieces.push(<mark key={`mark-${index}`} className="rounded bg-primary/15 px-0.5 text-inherit">{value.slice(start, end)}</mark>);
    cursor = end;
  });
  if (cursor < value.length) pieces.push(<React.Fragment key="text-end">{value.slice(cursor)}</React.Fragment>);
  return <span className={className}>{pieces}</span>;
}

