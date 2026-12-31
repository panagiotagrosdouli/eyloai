// A real search kept as a record: these studies, sample sizes and quoted words were read from
// their published abstracts through EYLO on 31 December 2026. Nothing here is invented, so
// anything added must be checked against the original record first.
export const EXAMPLE_QUESTION = 'sleep and memory consolidation';
export const EXAMPLE_STUDIES = Object.freeze([
  {
    title: 'The Limited Capacity of Sleep-Dependent Memory Consolidation',
    people: 'Feld, Weis and Born, 2016', place: 'University of Tübingen', sample: '101 people',
    finding: 'a limited capacity for sleep-dependent memory consolidation',
    doi: '10.3389/fpsyg.2016.01368', photo: 'Alte-aula-tuebingen-2018.jpg',
  },
  {
    title: 'Sleep-related memory consolidation in primary insomnia',
    people: 'Nissen and colleagues, 2011', place: 'University Medical Center Freiburg', sample: '86 people',
    finding: 'a significantly enhanced procedural memory consolidation',
    doi: '10.1111/j.1365-2869.2010.00872.x', photo: 'Luftbild Universitätsklinikum Freiburg 2012.jpg',
  },
  {
    title: 'Does abnormal sleep impair memory consolidation in schizophrenia?',
    people: 'Manoach and Stickgold, 2009', place: 'Massachusetts General Hospital', sample: 'not in the abstract',
    finding: 'may contribute substantially to generalized cognitive deficits',
    doi: '10.3389/neuro.09.021.2009', photo: 'Mass General Hospital - MGH.jpg',
  },
]);

export const CAMPUSES = Object.freeze([
  { name: 'University of Athens', photo: 'Universität von Athen.jpg' },
  { name: 'University of Cape Town', photo: 'UCT Upper Campus landscape view.jpg' },
  { name: 'University of Coimbra', photo: 'Courtyard of Paços da Universidade 89.jpg' },
  { name: 'University of Tokyo', photo: 'Yasuda Auditorium - Tokyo University 3.jpg' },
  { name: 'ETH Zurich', photo: 'ETH Zurich from Polyterrace.jpg' },
]);

const file = name => encodeURIComponent(name);
export const commonsImage = (name, width = 500) => `https://commons.wikimedia.org/wiki/Special:FilePath/${file(name)}?width=${width}`;
export const commonsPage = name => `https://commons.wikimedia.org/wiki/File:${file(name)}`;

// Each step is a screen that exists. The order is the order the work happens in.
export const RESEARCH_PATH = Object.freeze([
  { step: 'Ask', text: 'Five indexes, one search.', to: '/discover', open: true },
  { step: 'Read', text: 'Every finding in one table.', to: '/discover?q=sleep%20and%20memory%20consolidation', open: true },
  { step: 'Judge', text: 'Supports it, or challenges it?', to: '/projects' },
  { step: 'Decide', text: 'Keep the reason with the choice.', to: '/projects' },
  { step: 'Do', text: 'Tasks with real dates.', to: '/life' },
  { step: 'Write', text: 'Beside your notes and sources.', to: '/documents/new' },
]);

export const COMPLAINTS = Object.freeze([
  ['“I saved this paper in March. Why?”', 'Your verdict and note stay on it.'],
  ['“The AI gave me a reference that doesn’t exist.”', 'Every study opens its original.'],
  ['“I cited a preprint. The paper was already out.”', 'We flag likely duplicates and retractions.'],
  ['“Nobody remembers why we chose this method.”', 'Decisions keep their evidence.'],
]);
