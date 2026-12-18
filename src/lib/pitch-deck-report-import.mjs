import { assertPitchDeckEvidenceReferences } from './pitch-deck-evidence.mjs';

export const MAX_PITCH_REPORT_BYTES = 1000000;
const bounded = (value, limit = 4000) => {
  if (typeof value !== 'string' || value.length > limit) throw new Error('Invalid presentation text.');
  return value;
};
export function parsePitchDeckReport(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_PITCH_REPORT_BYTES) throw new Error('Presentation report exceeds 1 MB.');
  const report = JSON.parse(text);
  if (report?.format !== 'eylo-research-report-v1' || report.tool !== 'pitch-deck' || !Array.isArray(report.sources) || report.sources.length > 18 || !Array.isArray(report.analysis?.slides) || report.analysis.slides.length !== 10) throw new Error('Choose an EYLO pitch-deck JSON report.');
  const papers = [], funding = [];
  for (const source of report.sources) {
    const id = source?.reference;
    const match = typeof id === 'string' && /^([PF])([1-9]|10)$/.exec(id);
    if (!match) throw new Error('Invalid source reference.');
    const list = match[1] === 'P' ? papers : funding;
    if (Number(match[2]) !== list.length + 1 || (match[1] === 'F' && list.length >= 8)) throw new Error('Missing or duplicate source reference.');
    let url = '';
    if (source.url != null) {
      const parsed = new URL(bounded(source.url, 4000));
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('Unsafe source URL.');
      url = parsed.href;
    }
    const record = { title: bounded(source.title, 2500), source: bounded(source.publisher, 2500), year: bounded(source.year ?? '', 2500) };
    list.push(match[1] === 'P' ? { ...record, url } : { ...record, source_url: url });
  }
  const analysis = report.analysis;
  const deck = { deck_title: bounded(analysis.deck_title), deck_subtitle: bounded(analysis.deck_subtitle ?? ''), slides: analysis.slides.map(slide => {
    if (!Array.isArray(slide?.bullets) || slide.bullets.length < 2 || slide.bullets.length > 5 || !Array.isArray(slide.evidence_ids) || slide.evidence_ids.length > 18) throw new Error('Invalid slide fields.');
    return { title: bounded(slide.title), headline: bounded(slide.headline), bullets: slide.bullets.map(b => bounded(b)), speaker_notes: bounded(slide.speaker_notes ?? ''), evidence_ids: slide.evidence_ids.map(id => bounded(id, 3)) };
  }) };
  assertPitchDeckEvidenceReferences(deck, papers, funding);
  return { deck, sources: { papers, funding }, query: bounded(report.query, 2500), context: { audience: bounded(analysis.generation_context?.audience ?? ''), ask: bounded(analysis.generation_context?.ask ?? '') } };
}
