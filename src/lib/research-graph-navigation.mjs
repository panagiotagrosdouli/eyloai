// Route identifiers are selectors, never authorization. The owner-scoped graph
// must contain the requested project before any project relationships are shown.
const RECORD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const INVALID_GRAPH_SCOPE = 'invalid-project-scope';

export function graphScopeFromSearch(params) {
  const values = params.getAll('project_id');
  if (!values.length) return '';
  if (values.length !== 1 || !RECORD_ID.test(values[0])) return INVALID_GRAPH_SCOPE;
  return 'project:' + values[0];
}

export function graphSearchForScope(params, scope) {
  const next = new URLSearchParams(params);
  next.delete('project_id');
  if (scope === '') return next;
  if (typeof scope !== 'string' || !scope.startsWith('project:') || !RECORD_ID.test(scope.slice(8))) return null;
  next.set('project_id', scope.slice(8));
  return next;
}

export function graphProjectHref(id) {
  return typeof id === 'string' && RECORD_ID.test(id) ? '/knowledge-graph?project_id=' + encodeURIComponent(id) : null;
}

export function graphPaperLibraryHref(node, scope = '') {
  if (node?.type !== 'paper' || typeof node.entity_id !== 'string' || !RECORD_ID.test(node.entity_id)) return null;
  const params = graphSearchForScope(new URLSearchParams(), scope);
  if (!params) return null;
  params.set('focus', node.entity_id);
  return '/library?' + params.toString();
}
