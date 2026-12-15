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

const text = value => typeof value === 'string' ? value : '';
const list = value => Array.isArray(value) ? value : [];

export function buildProductEngineeringStatusSnapshot(matrix) {
  if (!matrix || !Array.isArray(matrix.products)) return null;
  const products = matrix.products
    .filter(product => Number.isInteger(product?.id) && text(product?.name))
    .map(product => {
      const historicalStatus = text(product.status) || 'Unknown';
      const sourceStatus = historicalStatus.toLocaleLowerCase();
      const implementationStage = /not started|not implemented|unimplemented/.test(sourceStatus)
        ? 'NOT STARTED'
        : /partial|in development/.test(sourceStatus)
          ? 'IN DEVELOPMENT'
          : /implemented|complete/.test(sourceStatus)
            ? 'IMPLEMENTED' : 'NOT STARTED';
      const blockers = list(product.known_blockers).filter(item => typeof item === 'string');
      return {
        id: product.id,
        name: product.name,
        status: blockers.length ? 'BLOCKED' : implementationStage,
        historicalStatus,
        verifiedScope: text(product.tracker_statement),
        remainingGaps: text(product.user_workflow_and_remaining_acceptance),
        frontendRoutes: list(product.frontend_routes).filter(route => typeof route?.path === 'string'),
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
    products,
  };
}
