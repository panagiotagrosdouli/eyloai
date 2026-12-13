// Source-only audit. No test execution or deployment authorization.
export function auditProductInventory(matrix, routes, trackedFiles, names) {
  const issues = [];
  const files = new Set(trackedFiles);
  const rows = Array.isArray(matrix?.products) ? matrix.products : [];
  const allRoutes = new Set([...routes.public_routes, ...routes.private_routes]);
  const ids = new Set();
  for (const row of rows) {
    if (!Number.isInteger(row?.id) || row.id < 1 || row.id > names.length || ids.has(row.id)
      || names[row.id - 1] !== row.name) issues.push('Invalid or duplicate canonical product identity.');
    ids.add(row?.id);
  }
  if (rows.length !== names.length || ids.size !== names.length) issues.push('Canonical product inventory is incomplete.');
  for (const type of ['public_routes', 'private_routes']) {
    const mapped = matrix?.[type];
    if (!Array.isArray(mapped) || mapped.length !== routes[type].length
      || new Set(mapped).size !== mapped.length || routes[type].some(path => !mapped.includes(path))) {
      issues.push('Route inventory drift: ' + type);
    }
  }
  const products = names.map((name, index) => {
    const id = index + 1;
    const row = rows.find(item => item?.id === id && item.name === name);
    const sources = Array.isArray(row?.source_files) ? row.source_files : [];
    const tests = Array.isArray(row?.automated_test_files) ? row.automated_test_files : [];
    const declared = Array.isArray(row?.declared_routes) ? row.declared_routes : [];
    const missing = [...new Set([...sources, ...tests, ...declared.map(route => route?.source)])]
      .filter(path => typeof path !== 'string' || !files.has(path));
    const unknownRoutes = declared.filter(route => !allRoutes.has(route?.path)).map(route => route?.path ?? null);
    const gaps = [];
    if (!row) gaps.push('missing product mapping');
    if (!sources.length) gaps.push('no source mapping');
    if (!tests.length) gaps.push('no test mapping');
    if (missing.length) gaps.push('missing tracked files');
    if (unknownRoutes.length) gaps.push('unknown declared routes');
    if (gaps.length) issues.push(name + ': ' + gaps.join(', '));
    return { id, name, mapped_source_count: sources.length, mapped_test_count: tests.length,
      declared_routes: declared.map(route => route?.path ?? null), missing_files: missing,
      unknown_routes: unknownRoutes, gaps, functional_acceptance: 'NOT_EVALUATED' };
  });
  const mappedRoutes = new Set(products.flatMap(row => row.declared_routes));
  const auxiliary = Array.isArray(matrix?.auxiliary_routes) ? matrix.auxiliary_routes : [];
  const auxiliaryPaths = new Set();
  const validKinds = ['platform', 'authentication', 'redirect', 'adjacent_feature'];
  for (const row of auxiliary) {
    if (!row || !allRoutes.has(row.path) || mappedRoutes.has(row.path) || auxiliaryPaths.has(row.path)
      || typeof row.source !== 'string' || !files.has(row.source)
      || !validKinds.includes(row.kind) || typeof row.purpose !== 'string' || !row.purpose.trim()
      || (row.kind === 'redirect' && (!allRoutes.has(row.target) || row.target === row.path))
      || (row.kind !== 'redirect' && row.target !== undefined)) {
      issues.push('Invalid auxiliary route classification: ' + String(row?.path ?? 'unknown'));
      continue;
    }
    auxiliaryPaths.add(row.path);
  }
  const unclassified = [...allRoutes].filter(path => !mappedRoutes.has(path) && !auxiliaryPaths.has(path)).sort();
  if (unclassified.length) issues.push('Unclassified routes: ' + unclassified.join(', '));
  return { scope: 'source-inventory-only', product_count: names.length,
    public_route_count: routes.public_routes.length, private_route_count: routes.private_routes.length,
    products, routes_without_product_mapping: [...allRoutes].filter(path => !mappedRoutes.has(path)).sort(),
    auxiliary_route_count: auxiliaryPaths.size, unclassified_routes: unclassified,
    decision: issues.length ? 'INVENTORY_GAPS' : 'INVENTORY_MAPPED',
    functional_acceptance_proven: false, production_authorized: false, issues };
}
