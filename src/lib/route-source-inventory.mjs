// Static authored route inventory for the current src/App.jsx routing contract.
// This does not replace an interactive browser audit or discover routes declared
// in other files; release reviewers must explicitly approve the source inventory.
const ROUTE = /<Route\s+path\s*=\s*["']([^"']+)["']/g;
const EXCLUDE = new Set(['*', '/*']);

function collect(source) {
  return [...source.matchAll(ROUTE)]
    .map(match => match[1])
    .filter(path => !EXCLUDE.has(path));
}

export function extractRouteSourceInventory(source) {
  if (typeof source !== 'string') throw new TypeError('Routing source must be a string.');
  const app = source.indexOf('function App()');
  const authenticated = source.indexOf('const AuthenticatedApp =');
  const protectedGate = source.indexOf('<Route element={<ProtectedRoute />}>');
  if (app < 0 || authenticated < 0 || protectedGate < 0
    || !(authenticated < protectedGate && protectedGate < app)) {
    throw new Error('App routing architecture changed; route inventory must be reviewed.');
  }
  const explicitPublic = collect(source.slice(app));
  const auxiliaryOutsideGate = collect(source.slice(authenticated, protectedGate));
  const protectedRoutes = collect(source.slice(protectedGate, app));
  const publicRoutes = [...new Set([...explicitPublic, ...auxiliaryOutsideGate])].sort();
  const privateRoutes = [...new Set(protectedRoutes)].sort();
  if (publicRoutes.length < 1 || privateRoutes.length < 1) {
    throw new Error('Empty source route inventory is not acceptable.');
  }
  if (publicRoutes.some(path => !path.startsWith('/'))
    || privateRoutes.some(path => !path.startsWith('/'))) {
    throw new Error('Unexpected relative route; manual review is required.');
  }
  return { public_routes: publicRoutes, private_routes: privateRoutes };
}

// Bounded static check for the current one-line JSX routing/import contract.
// A different route declaration shape requires manual review, not guessed bindings.
export function auditRouteSourceBindings(source, matrix, trackedFiles, routes) {
  const issues = [];
  const files = new Set(trackedFiles);
  const expectedPaths = new Set([...routes.public_routes, ...routes.private_routes]);
  const imports = new Map();
  for (const line of source.split('\n')) {
    const match = line.match(/^(?:import\s+(\w+)\s+from\s+|const\s+(\w+)\s*=\s*lazy\(\(\)\s*=>\s*import\()["'](?:@\/|\.\/)([^"']+)["']/);
    if (!match) continue;
    const base = 'src/' + match[3];
    const candidates = ['', '.jsx', '.js', '.tsx', '.ts', '.mjs'].map(ext => base + ext).filter(path => files.has(path));
    if (candidates.length === 1) imports.set(match[1] || match[2], candidates[0]);
  }
  const bindings = new Map();
  const wrappers = new Set(['PublicEntry', 'AiTool', 'PlanGate', 'CapabilityGate']);
  const authored = [...source.matchAll(/<Route\s+path\s*=\s*["']([^"']+)["']/g)];
  const lines = [...source.matchAll(/^[ \t]*<Route[ \t]+path[ \t]*=[ \t]*["']([^"'\r\n]+)["'][ \t]+element=\{([^\r\n]*)\}[ \t]*\/>[ \t]*\r?$/gm)];
  if (authored.length !== lines.length) issues.push('Unrecognized route declaration; manual source review required.');
  for (const [, path, element] of lines) {
    if (path === '*' || path === '/*') continue;
    let binding;
    const redirect = element.match(/^<Navigate\s+to=["'](\/[^"']*)["']\s+replace\s*\/>$/);
    if (redirect) {
      binding = { source: 'src/App.jsx', target: redirect[1].split(/[?#]/)[0] };
    } else {
      const tags = [...element.matchAll(/<([A-Z]\w*)\b/g)].map(match => match[1]).filter(name => !wrappers.has(name));
      if (tags.length === 1 && imports.has(tags[0])) binding = { source: imports.get(tags[0]) };
    }
    if (!binding || !expectedPaths.has(path) || !files.has(binding.source)) {
      issues.push('Unresolved route source: ' + path);
      continue;
    }
    if (bindings.has(path) && JSON.stringify(bindings.get(path)) !== JSON.stringify(binding)) {
      issues.push('Conflicting route bindings: ' + path);
    }
    bindings.set(path, binding);
  }
  for (const path of expectedPaths) if (!bindings.has(path)) issues.push('Missing route source: ' + path);
  for (const product of matrix.products || []) {
    for (const route of product.declared_routes || []) {
      const actual = bindings.get(route.path);
      if (!actual || actual.target !== undefined || actual.source !== route.source) {
        issues.push('Product ' + product.id + ' route source mismatch: ' + route.path);
      }
    }
  }
  for (const route of matrix.auxiliary_routes || []) {
    const actual = bindings.get(route.path);
    if (!actual || actual.source !== route.source
      || (route.kind === 'redirect' ? actual.target !== route.target : actual.target !== undefined)) {
      issues.push('Auxiliary route source mismatch: ' + route.path);
    }
  }
  return { checked_routes: bindings.size, issues };
}
