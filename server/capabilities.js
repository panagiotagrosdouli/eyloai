import { applyCors } from '../src/lib/api-cors.mjs';
import { analyticsEnabled } from '../src/lib/analytics-readiness.mjs';
import { readSupabaseApiConfig } from './supabase-config.mjs';
import { isBillingTestEnabled } from './billing-activation.mjs';
import { resolveEyraAiProvider } from './eyra-ai-provider.mjs';

function supabaseServerConfigured() {
  const config = readSupabaseApiConfig();
  // All protected services require the same validated project origin and
  // public credential that their authentication handlers use.
  return config.hasPublicConfig && config.hasServerConfig;
}

export default function handler(request, response) {
  if (applyCors(request, response, ["GET"])) return;
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'Method not allowed.' });
  }
  const aiProvider = resolveEyraAiProvider(process.env, { requestHeaders: request.headers });
  return response.status(200).json({
    ai: Boolean(['openai', 'gateway', 'ollama'].includes(aiProvider.provider)
      && aiProvider.configured && supabaseServerConfigured()),
    // Delivery credentials alone do not establish verified provider/inbox acceptance.
    contact: Boolean(process.env.CONTACT_PUBLIC_ENABLED === '1' && process.env.RESEND_API_KEY && process.env.CONTACT_TO_EMAIL && process.env.RESEND_FROM_EMAIL && readSupabaseApiConfig().hasServerConfig),
    // Never advertise paid checkout from credential presence alone.
    billing: isBillingTestEnabled(),
    // Vercel only authorizes the daily scheduler when CRON_SECRET is present.
    // Use that same server-side guard for the public capability so the UI does
    // not call a configured daily job "manual" (or advertise one that cannot
    // authenticate). Each active query is sent to external research/funding
    // sources by the scheduler.
    scheduled_monitoring: Boolean(process.env.CRON_SECRET && readSupabaseApiConfig().hasServerConfig),
    // Do not advertise the RPC before actual production Supabase acceptance.
    // Operator enablement is a manual post-verification switch.
    institution_analytics: analyticsEnabled(),
  });
}
