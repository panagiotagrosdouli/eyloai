const RECORD_TYPE_LABELS = new Map([
  ['article', 'Article record'],
  ['article-journal', 'Journal article record'],
  ['journal-article', 'Journal article record'],
  ['journalarticle', 'Journal article record'],
  ['review', 'Review record'],
  ['review-article', 'Review article record'],
  ['reviewarticle', 'Review article record'],
  ['book', 'Book record'],
  ['book-chapter', 'Book chapter'],
  ['book-review', 'Book review'],
  ['conference-abstract', 'Conference abstract only'],
  ['conference-paper', 'Conference paper record'],
  ['data-paper', 'Data paper'],
  ['dissertation', 'Thesis or dissertation'],
  ['editorial', 'Editorial'],
  ['erratum', 'Correction notice'],
  ['letter', 'Letter'],
  ['preprint', 'Preprint'],
  ['posted-content', 'Posted content'],
  ['postedcontent', 'Posted content'],
  ['proceedings-article', 'Conference paper record'],
  ['conferencepaper', 'Conference paper record'],
  ['reference-entry', 'Reference entry'],
  ['report', 'Research report'],
  ['retraction', 'Retraction notice'],
  ['software-paper', 'Software paper'],
  ['standard', 'Standard'],
]);

export function publicationTypeLabel(value) {
  const normalized = String(value || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  return RECORD_TYPE_LABELS.get(normalized) || 'Record type not reported';
}
