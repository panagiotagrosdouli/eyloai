// The Evidence Thread: the six stages of a piece of research and where each
// one lives in the workspace. Every path is an existing route.
export const THREAD_STAGES = Object.freeze([
  { id: 'question', label: 'Question', to: '/search' },
  { id: 'sources', label: 'Sources', to: '/library' },
  { id: 'verification', label: 'Verification', to: '/literature-review' },
  { id: 'project', label: 'Project', to: '/projects' },
  { id: 'decision', label: 'Decision', to: '/projects' },
  { id: 'next', label: 'Next action', to: '/life' },
]);

/** @type {Array<[RegExp, string]>} */
const PATH_STAGES = [
  [/^\/workspace\/literature-search$/, 'question'],
  [/^\/library$/, 'sources'],
  [/^\/(literature-review|research-gaps)$/, 'verification'],
  [/^\/projects\/[^/]+\/decisions$/, 'decision'],
  [/^\/projects(\/.*)?$/, 'project'],
  [/^\/(life|calendar)(\/.*)?$/, 'next'],
];

/** Null means the page is not a research stage, so no thread is shown. */
export function threadStageForPath(pathname) {
  return PATH_STAGES.find(([pattern]) => pattern.test(pathname))?.[1] ?? null;
}
