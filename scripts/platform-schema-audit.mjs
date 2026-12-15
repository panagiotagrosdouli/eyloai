/** Build a catalog-only audit from the canonical 77-product inventory.
 * No table data is accessed. Presence and RLS flags do not prove policies.
 */
export function requiredSchemaTables(inventory) {
  if (!Array.isArray(inventory?.products) || inventory.products.length !== 77 || !Array.isArray(inventory.additional_entities)) throw new Error('Canonical product inventory required.');
  const ids = new Set();
  const names = new Set();
  for (const product of inventory.products) {
    if (!Number.isInteger(product?.id) || product.id < 1 || product.id > 77 || ids.has(product.id) || !Array.isArray(product.supabase_entities)) throw new Error('Invalid product inventory.');
    ids.add(product.id);
    for (const name of product.supabase_entities) names.add(name);
  }
  for (const name of inventory.additional_entities) names.add(name);
  if (!names.size || names.size > 500 || [...names].some(name => typeof name !== 'string' || !/^[a-z][a-z0-9_]{0,62}$/.test(name))) throw new Error('Invalid schema table inventory.');
  return [...names].sort();
}
export function buildPlatformSchemaAudit(inventory) {
  const names = requiredSchemaTables(inventory);
  return 'WITH required(name) AS (VALUES ' + names.map(name => "('" + name + "')").join(',') + ") SELECT required.name, c.oid IS NOT NULL AS present, CASE WHEN c.oid IS NOT NULL THEN c.relrowsecurity END AS rls_enabled, CASE WHEN c.oid IS NOT NULL THEN c.relforcerowsecurity END AS rls_forced FROM required LEFT JOIN pg_catalog.pg_namespace n ON n.nspname='public' LEFT JOIN pg_catalog.pg_class c ON c.relnamespace=n.oid AND c.relname=required.name AND c.relkind IN ('r','p') ORDER BY required.name;";
}
export function evaluatePlatformSchemaAudit(inventory, rows) {
  const names = requiredSchemaTables(inventory);
  if (!Array.isArray(rows) || rows.length !== names.length) throw new Error('Incomplete schema audit inventory.');
  const seen = new Set();
  for (const row of rows) {
    if (!names.includes(row?.name) || seen.has(row.name) || typeof row.present !== 'boolean'
      || (row.present ? typeof row.rls_enabled !== 'boolean' || typeof row.rls_forced !== 'boolean' : row.rls_enabled !== null || row.rls_forced !== null)) throw new Error('Malformed or duplicate schema audit record.');
    seen.add(row.name);
  }
  const missing = rows.filter(row => !row.present).map(row => row.name).sort();
  const rlsDisabled = rows.filter(row => row.present && !row.rls_enabled).map(row => row.name).sort();
  return { required: names.length, present: names.length - missing.length, rlsEnabled: names.length - missing.length - rlsDisabled.length, missing, rlsDisabled,
    metadata_check_passed: !missing.length && !rlsDisabled.length, hosted_acceptance_proven: false, production_authorized: false };
}
