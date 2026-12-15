import { assertPitchDeckEvidenceReferences } from './pitch-deck-evidence.mjs';

/** Apply a user edit atomically; preserve evidence manifest and all untouched slides. */
export function editPitchDeckSlide(deck, index, draft, papers = [], funding = []) {
  if (!Array.isArray(deck?.slides) || !Number.isInteger(index) || index < 0 || index >= deck.slides.length) throw new Error('Choose a valid slide.');
  const fields = ['title', 'headline', 'speaker_notes'];
  for (const field of fields) {
    if (typeof draft?.[field] !== 'string' || draft[field].length > (field === 'speaker_notes' ? 2000 : 240)) throw new Error('Slide text exceeds the supported field limits.');
  }
  if (!draft.title.trim() || !draft.headline.trim()) throw new Error('Enter a slide title and headline.');
  if (!Array.isArray(draft.bullets) || draft.bullets.length < 2 || draft.bullets.length > 5 || draft.bullets.some(b => typeof b !== 'string' || !b.trim() || b.length > 240)) throw new Error('Enter two to five bullets, up to 240 characters each.');
  const updated = { ...deck, slides: deck.slides.map((slide, i) => i === index ? { ...slide, title: draft.title.trim(), headline: draft.headline.trim(), bullets: draft.bullets.map(b => b.trim()), speaker_notes: draft.speaker_notes.trim() } : slide) };
  return assertPitchDeckEvidenceReferences(updated, papers, funding);
}
