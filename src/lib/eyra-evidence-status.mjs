import { uniqueEyraSourceRecords } from './eyra-citation-ids.mjs';

/**
 * A citation chip means the answer references a retrieved record. It does NOT
 * prove that the linked source supports the surrounding claim or that EYRA
 * inspected full text. Preserve this distinction in UI and saved history.
 *
 * @param {unknown} sources
 * @returns {{items: Array<{id:string,title:string,url:string,kind:string,scope:string,meta:string}>, hiddenCount:number, summary:string}}
 */
export function describeEyraCitedEvidence(sources) {
  const records = uniqueEyraSourceRecords(sources).slice(0, 80);
  const items = [];
  const hiddenCount = Array.isArray(sources) ? sources.length - records.length : 0;
  for (const source of records) {
    const { id, url } = source;
    const kind = id[0] === 'P' ? 'Publication' : id[0] === 'F' ? 'Funding record' : id[0] === 'R' ? 'Researcher profile' : 'Institution record';
    const scope = id[0] === 'P'
      ? 'Bibliographic/abstract record only; full text and claim support not independently verified'
      : id[0] === 'F'
        ? 'Retrieved opportunity record; current eligibility and deadline require official confirmation'
        : 'Retrieved profile metadata; identity, affiliation and current status require confirmation';
    items.push({
      id,
      title: String(source.title || kind).replace(/\s+/g, ' ').trim().slice(0, 300),
      url,
      meta: String(source.meta || '').slice(0, 600),
      kind,
      scope,
    });
  }
  const summary = !items.length
    ? 'No linked retrieved records. Check claims against independent sources.'
    : `${items.length} linked retrieved ${items.length === 1 ? 'record' : 'records'}. Links and citation IDs are checked; scientific claims, full texts, eligibility and metadata accuracy are not independently verified.`;
  return { items, hiddenCount, summary };
}
