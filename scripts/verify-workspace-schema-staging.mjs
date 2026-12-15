import { pathToFileURL } from 'node:url';

import { verifyStagingConfig } from './verify-staging-config.mjs';

export const WORKSPACE_SCHEMA_CONTRACTS = Object.freeze([
  { table: 'profiles', columns: 'user_id,data' },
  { table: 'projects', columns: 'id,user_id,created_date,updated_date' },
  { table: 'notes', columns: 'id,user_id,created_date,updated_date' },
  { table: 'saved_papers', columns: 'id,user_id,created_date,updated_date' },
  { table: 'saved_opportunities', columns: 'id,user_id,created_date,updated_date' },
  { table: 'life_tasks', columns: 'id,user_id,created_date,updated_date' },
  { table: 'study_flashcard_decks', columns: 'id,user_id,created_date,updated_date' },
  { table: 'calendar_events', columns: 'id,user_id,created_date,updated_date' },
  { table: 'eylo_files', columns: 'id,user_id,project_id,updated_at' },
  { table: 'eylo_file_versions', columns: 'id,user_id,file_id,version_number' },
  { table: 'research_datasets', columns: 'id,user_id,created_date,updated_date' },
]);

/**
 * An isolated staging project must be explicitly confirmed by its owner.
 * This prevents accidentally probing live EYLO or the unrelated connected tenant.
 * No secrets, tokens, URLs or customer records are ever printed.
 */
// This is an accidental-target/credential guard, not token signature verification.
function decodeJwt(token) {
  const segments = token.split('.');
  if (segments.length !== 3 || segments.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) return null;
  try {
    const header = JSON.parse(Buffer.from(segments[0], 'base64url').toString('utf8'));
    const claims = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8'));
    if (!header || typeof header.alg !== 'string' || header.alg.toLowerCase() === 'none' || !claims || typeof claims !== 'object') return null;
    return claims;
  } catch { return null; }
}

export function assertStagingSchemaConfig(env) {
  const url = String(env.VITE_SUPABASE_URL || '');
  const publicKey = String(env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY || '');
  const bearer = String(env.EYLO_STAGING_TEST_JWT || '');
  const staging = verifyStagingConfig({ ...env, VITE_SUPABASE_ANON_KEY: publicKey });
  const publicClaims = publicKey.startsWith('sb_publishable_') ? null : decodeJwt(publicKey);
  const validPublicKey = /^sb_publishable_[A-Za-z0-9_-]+$/.test(publicKey)
    || (publicClaims?.role === 'anon' && publicClaims.ref === staging.projectRef);
  const claims = decodeJwt(bearer);
  const authenticatedAudience = claims?.aud === 'authenticated'
    || (Array.isArray(claims?.aud) && claims.aud.includes('authenticated'));
  const validTestUser = claims?.role === 'authenticated' && authenticatedAudience
    && claims.iss === url + '/auth/v1' && claims.is_anonymous !== true
    && typeof claims.sub === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(claims.sub)
    && Number.isFinite(claims.exp) && claims.exp > Date.now() / 1000;
  if (!staging.ok || !validPublicKey || !validTestUser) {
    throw new Error('An owner-confirmed, isolated staging Supabase URL, public key, and unexpired matching disposable test-user token are required. Production, unrelated projects and server credentials are forbidden.');
  }
  return { url, publicKey, bearer };
}

/** Read-only HEAD probes validate table/column visibility through actual PostgREST. */
export async function verifyStagingWorkspaceSchema(env, fetchImpl = globalThis.fetch) {
  const config = assertStagingSchemaConfig(env);
  const results = [];
  for (const { table, columns } of WORKSPACE_SCHEMA_CONTRACTS) {
    let result;
    try {
      const response = await fetchImpl(`${config.url}/rest/v1/${table}?select=${encodeURIComponent(columns)}&limit=1`, {
        method: 'HEAD',
        headers: {
          apikey: config.publicKey,
          authorization: `Bearer ${config.bearer}`,
          accept: 'application/json',
        },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      // No body is read; never fetch or log private staging rows.
      result = {
        table,
        status: response.ok && !response.redirected && response.status >= 200 && response.status < 300 ? 'verified' : ([400, 404].includes(response.status) ? 'schema_or_visibility_failure' : 'request_failed'),
        http_status: response.status,
      };
    } catch {
      result = { table, status: 'connection_failed' };
    }
    results.push(result);
  }
  return {
    decision: results.every(row => row.status === 'verified') ? 'PASS' : 'FAIL',
    mode: 'isolated_staging_read_only',
    scope: 'postgrest_schema_visibility_only',
    rls_acceptance_proven: false,
    checked: results.length,
    results,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  verifyStagingWorkspaceSchema(process.env)
    .then(result => {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
      if (result.decision !== 'PASS') process.exitCode = 1;
    })
    .catch(() => {
      process.stderr.write('Staging schema preflight refused: verify owner-confirmed staging identity and disposable credentials. Values were not logged.\n');
      process.exitCode = 1;
    });
}
