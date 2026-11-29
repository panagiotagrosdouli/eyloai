const KNOWN_SOURCES = new Set([
  'profile', 'projects', 'papers', 'researchers', 'opportunities',
  'searches', 'ideas', 'notes', 'tasks', 'decks',
]);

/** Keep unavailable workspace reads explicit in any prompt built from partial data. */
export function formatWorkspaceCoverage(status, warnings = []) {
  const unavailable = [...new Set(
    (Array.isArray(warnings) ? warnings : [])
      .map((warning) => warning?.source)
      .filter((source) => KNOWN_SOURCES.has(source)),
  )];

  if (status !== 'partial' || unavailable.length === 0) {
    return 'Workspace source coverage: all requested sources loaded.';
  }

  return [
    'Workspace source coverage: PARTIAL.',
    `Unavailable reads: ${unavailable.join(', ')}.`,
    'Unavailable sources were omitted; do not interpret their missing records as evidence that the user has no activity or saved data there.',
  ].join(' ');
}
