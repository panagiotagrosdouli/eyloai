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

const MAX_PRESENTATION_SLIDES = 30;

function assertSlideCollection(deck) {
  if (!Array.isArray(deck?.slides) || deck.slides.length < 1 || deck.slides.length >= MAX_PRESENTATION_SLIDES) {
    throw new Error('Presentation must contain between one and thirty slides.');
  }
}

/** Add a clean slide without inheriting another slide's citations. */
export function addPitchDeckSlide(deck, papers = [], funding = []) {
  assertSlideCollection(deck);
  const slide = { title: 'New slide', headline: 'Add a headline', bullets: ['First point', 'Second point'], speaker_notes: '', evidence_ids: [] };
  return assertPitchDeckEvidenceReferences({ ...deck, slides: [...deck.slides, slide] }, papers, funding);
}

/** Duplicate editable content while retaining its explicit evidence manifest. */
export function duplicatePitchDeckSlide(deck, index, papers = [], funding = []) {
  assertSlideCollection(deck);
  if (!Number.isInteger(index) || index < 0 || index >= deck.slides.length) throw new Error('Choose a valid slide.');
  const source = deck.slides[index];
  const duplicate = { ...source, title: `${source.title} (copy)`, bullets: [...source.bullets], evidence_ids: [...source.evidence_ids] };
  const slides = [...deck.slides];
  slides.splice(index + 1, 0, duplicate);
  return assertPitchDeckEvidenceReferences({ ...deck, slides }, papers, funding);
}

/** Move one slide by one position; boundary moves are safe no-ops. */
export function movePitchDeckSlide(deck, index, direction, papers = [], funding = []) {
  if (!Array.isArray(deck?.slides) || !Number.isInteger(index) || index < 0 || index >= deck.slides.length || ![-1, 1].includes(direction)) {
    throw new Error('Choose a valid slide and direction.');
  }
  const next = index + direction;
  if (next < 0 || next >= deck.slides.length) return deck;
  const slides = [...deck.slides];
  [slides[index], slides[next]] = [slides[next], slides[index]];
  return assertPitchDeckEvidenceReferences({ ...deck, slides }, papers, funding);
}
