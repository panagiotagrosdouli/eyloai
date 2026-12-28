import { readSupabaseApiConfig } from './supabase-config.mjs';
import { unsafePublicEnvironmentVariables } from './public-env.mjs';
import { resolveEyraAiProvider } from './eyra-ai-provider.mjs';

// Operator-side only. Report variable names, never their values or provider errors.
export function diagnoseConfiguration(env = process.env) {
  const present = key => Boolean(String(env[key] || '').trim());
  const config = readSupabaseApiConfig(env);
  const database = [];
  if (config.urlConflict) database.push('SUPABASE_URL and VITE_SUPABASE_URL (conflicting projects)');
  else if (!present('SUPABASE_URL') && !present('VITE_SUPABASE_URL')) database.push('SUPABASE_URL or VITE_SUPABASE_URL');
  else if (!config.url) database.push('SUPABASE_URL or VITE_SUPABASE_URL (invalid official HTTPS project URL)');
  if (!config.publicKey) database.push('SUPABASE_PUBLISHABLE_KEY or SUPABASE_ANON_KEY or VITE_SUPABASE_ANON_KEY');
  if (!config.serverKey) database.push('SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY');

  const aiProvider = resolveEyraAiProvider(env);
  const aiProviderMissing = aiProvider.provider === 'none'
    ? ['EYRA_AI_PROVIDER (explicitly choose gateway, openai, or ollama)']
    : aiProvider.provider === 'invalid'
      ? ['EYRA_AI_PROVIDER (unsupported value)']
      : aiProvider.configured === false
        ? [aiProvider.provider === 'gateway'
          ? 'AI_GATEWAY_API_KEY or VERCEL_OIDC_TOKEN'
          : aiProvider.provider === 'openai' ? 'OPENAI_API_KEY' : 'OLLAMA_BASE_URL']
        : [];

  const groups = {
    ai: [...database, ...aiProviderMissing],
    discovery: database.filter(item => !item.startsWith('SUPABASE_PUBLISHABLE_KEY')),
    contact: ['RESEND_API_KEY', 'CONTACT_TO_EMAIL', 'RESEND_FROM_EMAIL'].filter(key => !present(key)),
    billing: [...database, ...['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRO_PRICE_ID', 'STRIPE_FOUNDER_PRICE_ID'].filter(key => !present(key))],
  };
  const unsafe = unsafePublicEnvironmentVariables(env);
  return {
    decision: unsafe.length ? 'UNSAFE_PUBLIC_CONFIGURATION' : Object.values(groups).some(missing => missing.length) ? 'CONFIGURATION_INCOMPLETE' : 'CONFIGURATION_PRESENT',
    services: Object.fromEntries(Object.entries(groups).map(([name, missing]) => [name, {
      configured: missing.length === 0,
      missing,
      ...(name === 'ai' ? { provider: aiProvider.provider } : {}),
    }])),
    unsafe_public_variables: unsafe,
    required_verification: {
      discovery: 'Verify the reviewed consume_discovery_rate_limit migration and service-role RPC access in the intended database. Configuration presence alone cannot verify the quota service.',
      ai: 'Verify authenticated EYRA requests, usage controls and provider access on isolated staging.',
      billing: 'Verify Stripe test-mode checkout, signed webhooks and entitlement lifecycle before enabling paid access.',
      contact: 'Verify the sending domain and actual message delivery.',
      privacy_and_operations: 'Verify two-account isolation, Storage access, deletion and backup restore on isolated staging.',
    },
    note: 'Local configuration presence only; no network requests, secret values, migrations or production authorization.',
  };
}
