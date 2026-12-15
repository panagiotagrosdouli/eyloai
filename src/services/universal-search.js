import { getUsableSession, invalidateAuthentication, requireSupabase } from '@/lib/supabaseClient';
import { environment } from '@/lib/config/env';
import { sessionRequest, readProtectedJson } from '@/lib/auth/sessionRequest.mjs';
import { searchWorkspaceForOwner } from '@/lib/workspace-search-session.mjs';
export { searchSourcePage } from '@/lib/universal-search-domain.mjs';

export async function searchWorkspaceSource(options) {
  const { ownerId, signal: callerSignal } = options;
  callerSignal?.throwIfAborted();
  const timeout = AbortSignal.timeout(15000);
  const signal = callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout;
  return searchWorkspaceForOwner({
    options: { ...options, signal }, ownerId, config: environment,
    request: (url, init, expectedUserId) => sessionRequest(url, init, {
      auth: requireSupabase().auth, getUsableSession, invalidateAuthentication, expectedUserId,
    }),
    readJson: readProtectedJson,
  });
}
