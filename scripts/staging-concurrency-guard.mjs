import { verifyStagingConfig } from './verify-staging-config.mjs';

export function approvedConcurrencyOrigin(env) {
  const url = env.EYLO_STAGING_SUPABASE_URL?.replace(/\/$/, '');
  const check = verifyStagingConfig({
    ...env, VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: env.EYLO_STAGING_SUPABASE_ANON_KEY,
  });
  const owner = env.EYLO_STAGING_TEST_OWNER_EMAIL?.trim().toLowerCase();
  const outsider = env.EYLO_STAGING_TEST_OUTSIDER_EMAIL?.trim().toLowerCase();
  if (!check.ok || env.EYLO_STAGING_ALLOW_EPHEMERAL_WRITES !== 'YES'
    || !owner || !outsider || owner === outsider
    || !env.EYLO_STAGING_TEST_OWNER_PASSWORD || !env.EYLO_STAGING_TEST_OUTSIDER_PASSWORD) {
    throw new Error('Concurrency acceptance requires confirmed isolated staging, a public key, distinct disposable accounts and explicit write permission.');
  }
  return url;
}

export async function finishConcurrencyTest(clients, cleanup) {
  const outcomes = await Promise.allSettled([Promise.resolve().then(cleanup)]);
  // Revoke only fixture sessions, even when the row deletion fails.
  const sessions = await Promise.allSettled(clients.map(async client => {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw new Error();
  }));
  if ([...outcomes, ...sessions].some(result => result.status !== 'fulfilled')) {
    throw new Error('Staging cleanup incomplete. Check the disposable project and test sessions privately.');
  }
}
