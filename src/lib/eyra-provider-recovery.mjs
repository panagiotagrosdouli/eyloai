import { describeEyraFailure, isEyraSessionFailure, isEyraToolOutcomeUncertain } from './eyra-failure-guidance.mjs';

// This only describes a known provider failure that has already occurred.
// A configured API key is not a health check, and no new paid AI request is made.
export function eyraProviderRecoveryNotice(error) {
  const code = typeof error?.code === 'string' ? error.code : '';
  const status = error?.status;
  let title = null;
  if (isEyraToolOutcomeUncertain(error)) {
    title = 'Check workspace actions before retrying';
  } else if (isEyraSessionFailure(error)) {
    return null;
  } else if (code === 'OPENAI_QUOTA_EXHAUSTED') {
    title = 'EYRA AI credits are unavailable';
  } else if (code === 'PLAN_LIMIT_REACHED') {
    title = 'EYRA plan limit reached';
  } else if (code === 'OPENAI_RATE_LIMITED') {
    title = 'EYRA is temporarily rate-limited';
  } else if (code === 'AI_PROVIDER_NOT_CONFIGURED' || code === 'OPENAI_NOT_CONFIGURED' || code === 'OPENAI_AUTH_FAILED'
    || code === 'AI_GATEWAY_NOT_CONFIGURED' || code === 'AI_GATEWAY_AUTH_FAILED') {
    title = 'EYRA provider needs attention';
  } else if (code === 'OPENAI_LIMIT_UNCLASSIFIED' || status === 429) {
    title = 'EYRA limit could not be classified';
  }
  return title ? { title, message: describeEyraFailure(error) } : null;
}
