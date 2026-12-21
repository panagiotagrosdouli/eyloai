export const ENGINEERING_STATUS_LEVELS = Object.freeze([
  'NOT STARTED',
  'IN DEVELOPMENT',
  'IMPLEMENTED',
  'LOCALLY VERIFIED',
  'CI VERIFIED',
  'MERGED',
  'STAGING VERIFIED',
  'PRODUCTION VERIFIED',
  'BLOCKED',
]);

export const ENGINEERING_INVENTORY_SIZE = 77;

const text = value => typeof value === 'string' ? value : '';
const list = value => Array.isArray(value) ? value : [];

export function buildProductEngineeringStatusSnapshot(matrix) {
  if (!matrix || !Array.isArray(matrix.products) || !matrix.products.length || matrix.products.length > ENGINEERING_INVENTORY_SIZE) return null;
  const ids = new Set();
  for (const product of matrix.products) {
    if (!Number.isInteger(product?.id) || product.id < 1 || product.id > ENGINEERING_INVENTORY_SIZE || ids.has(product.id)
      || !text(product.name).trim()) return null;
    ids.add(product.id);
  }
  const products = matrix.products
    .map(product => {
      const historicalStatus = text(product.status).trim() || 'Unknown';
      const sourceStatus = historicalStatus.toLowerCase();
      // Exact vocabulary: "incomplete" must never match "complete".
      const implementationStage = ['not started','not implemented','unimplemented'].includes(sourceStatus)
        ? 'NOT STARTED'
        : ['partial','partially implemented','in development','incomplete'].includes(sourceStatus)
          ? 'IN DEVELOPMENT'
          : ['implemented','complete','completed'].includes(sourceStatus)
            ? 'IMPLEMENTED' : 'NOT STARTED';
      const blockers = list(product.known_blockers).filter(item => typeof item === 'string');
      return {
        id: product.id,
        name: product.name,
        status: blockers.length ? 'BLOCKED' : implementationStage,
        historicalStatus,
        implementationStage,
        verifiedScope: text(product.tracker_statement),
        remainingGaps: text(product.user_workflow_and_remaining_acceptance),
        frontendRoutes: list(product.frontend_routes).filter(route => typeof route?.path === 'string')
          .map(({ path, source }) => ({ path, source: text(source) })),
        backendServices: list(product.backend_apis).filter(item => typeof item === 'string'),
        databaseEntities: list(product.supabase_entities).filter(item => typeof item === 'string'),
        migrationFiles: list(product.migration_files).filter(item => typeof item === 'string'),
        testFiles: list(product.automated_test_files).filter(item => typeof item === 'string'),
        automatedTestEvidence: text(product.automated_test_status),
        integrationTestEvidence: text(product.integration_test_status),
        latestValidatedCommit: text(product.automated_test_source_commit) || text(product.implementation_commit),
        implementationCommit: text(product.implementation_commit),
        pullRequestReferences: list(product.open_prs).filter(Number.isInteger),
        pullRequestStatus: 'UNVERIFIED — live GitHub state must be refreshed',
        stagingAcceptance: text(product.staging_verification) || 'No staging evidence recorded',
        productionAcceptance: text(product.production_verification) || 'No production evidence recorded',
        deploymentDependencies: list(product.deployment_dependencies).filter(item => typeof item === 'string'),
        blockers,
      };
    })
    .sort((a, b) => a.id - b.id);
  if (!products.length) return null;
  return {
    scope: text(matrix.scope),
    auditedMainCommit: text(matrix.audited_main_commit),
    inventoryCommit: text(matrix.inventory_commit),
    productCount: products.length,
    missingIds: Array.from({length:ENGINEERING_INVENTORY_SIZE},(_,index)=>index+1).filter(id=>!ids.has(id)),
    products,
  };
}

/** A historical status summary, never a release authorization or live verification. */
export function summarizeProductEngineering(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.products) || !Array.isArray(snapshot.missingIds)) return null;
  const result = { expected:ENGINEERING_INVENTORY_SIZE, recorded:snapshot.products.length, missing:snapshot.missingIds.length,
    blocked:0, notStarted:0, inDevelopment:0, implemented:0 };
  for (const product of snapshot.products) {
    if(product.status==='BLOCKED') result.blocked++;
    if(product.implementationStage==='IN DEVELOPMENT') result.inDevelopment++;
    else if(product.implementationStage==='IMPLEMENTED') result.implemented++;
    else result.notStarted++;
  }
  return result;
}
