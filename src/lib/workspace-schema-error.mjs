/**
 * Surface deployment/schema drift without pretending an unavailable workspace is empty.
 * Avoid reflecting SQL, table names supplied by untrusted servers, or credentials.
 */
export function workspaceDataError(error) {
  if (!error) return null;
  const code = String(error.code || '');
  const message = String(error.message || '').toLowerCase();

  // One record was asked for and the account has none: deleted, or never this person's.
  if (code === 'PGRST116') {
    return Object.assign(new Error('This item is not in your workspace. It may have been deleted, or it belongs to another account.'), { code, status: 404, cause: error });
  }

  const missingTable = code === '42P01' || code === 'PGRST205'
    || /could not find the table .* in the schema cache/.test(message)
    || /relation [^ ]+ does not exist/.test(message);
  const missingColumn = code === '42703' || code === 'PGRST204'
    || /column [^ ]+ does not exist/.test(message)
    || /could not find the .* column .* in the schema cache/.test(message);
  const missingFunction = code === '42883' || code === 'PGRST202'
    || /function [^ ]+ does not exist/.test(message)
    || /could not find the function .* in the schema cache/.test(message);

  if (!missingTable && !missingColumn && !missingFunction) return error;
  const normalized = Object.assign(new Error(missingTable
    ? 'This EYLO workspace is connected to a database missing a required table. The deployment owner must verify the Supabase project and apply the reviewed migrations.'
    : missingColumn
      ? 'This EYLO workspace has a database schema mismatch. The deployment owner must verify the Supabase project and its reviewed migrations.'
      : 'This EYLO workspace is connected to a database missing a required operation. The deployment owner must verify the Supabase project and apply the reviewed migrations.'), {
    code: 'WORKSPACE_SCHEMA_MISMATCH',
    status: 503,
  });
  normalized.name = 'WorkspaceSchemaError';
  return normalized;
}
