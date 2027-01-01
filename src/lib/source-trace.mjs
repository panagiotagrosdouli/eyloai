import { abstractSentences } from './evidence-snapshot.mjs';

export const TRACE_FIELDS = Object.freeze([
  { kind: 'design', label: 'Design' },
  { kind: 'sample', label: 'Sample' },
  { kind: 'finding', label: 'Finding' },
]);

/** Split an abstract into sentences and mark the ones each field was read from.
 * @param {string} summary
 * @param {Record<string, any>} snapshot result of evidenceSnapshot() */
export function traceSentences(summary, snapshot) {
  return abstractSentences(summary).map(text => ({
    text,
    kinds: TRACE_FIELDS.filter(({ kind }) => {
      const found = snapshot?.[kind];
      return found?.from === 'abstract' && found.quote && text.includes(found.quote);
    }).map(({ kind }) => kind),
  }));
}
