import { searchSourcePage } from './universal-search-domain.mjs';

const RPC_NAMES = new Set(['search_workspace_records','search_private_files','search_learning_records']);

/** The request adapter must attach the initiating user's verified access token. */
export async function searchWorkspaceForOwner({ options, ownerId, config, request, readJson }) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) throw Object.assign(new Error('Sign in to search your workspace.'), { code: 'AUTH_REQUIRED' });
  if (!config?.ok || !config.values?.VITE_SUPABASE_URL || !config.values?.VITE_SUPABASE_ANON_KEY) {
    throw Object.assign(new Error('Workspace search is not configured.'), { code: 'SUPABASE_CONFIGURATION_ERROR' });
  }
  const origin = config.values.VITE_SUPABASE_URL.replace(/\/$/, '');
  const signal = options.signal;
  signal?.throwIfAborted();
  const result = await searchSourcePage({
    ...options,
    rpc: async (name, args, requestSignal) => {
      if (!RPC_NAMES.has(name)) throw new Error('Unsupported search function.');
      requestSignal?.throwIfAborted();
      const response = await request(origin + '/rest/v1/rpc/' + name, {
        method: 'POST',
        headers: { apikey: config.values.VITE_SUPABASE_ANON_KEY, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(args), signal: requestSignal, cache: 'no-store', redirect: 'error',
      }, ownerId);
      const data = await readJson(response);
      requestSignal?.throwIfAborted();
      if (!response.ok) return { error: { code: 'SEARCH_FAILED', message: 'Workspace search could not be completed.' } };
      return { data };
    },
  });
  signal?.throwIfAborted();
  return result;
}

/** Never show a snapshot for a different query, filter, or page selection. */
export function currentSearchSnapshot(snapshot, query, source, pages) {
  return snapshot?.query === query && snapshot.source === source && snapshot.pages === pages ? snapshot : null;
}
