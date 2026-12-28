// A safe human-readable diagnostic for the EYRA response path.
// Provider free-text messages are untrusted and must never be repeated here.
const TOOL_OUTCOME_UNCERTAIN = new Set([
  'TOOL_FOLLOWUP_RATE_LIMITED', 'TOOL_FOLLOWUP_QUOTA_EXHAUSTED',
  'TOOL_FOLLOWUP_LIMIT_UNCLASSIFIED', 'TOOL_FOLLOWUP_FAILED',
  'TOOL_BUDGET_EXCEEDED', 'INVALID_TOOL_SEQUENCE',
]);

export function isEyraToolOutcomeUncertain(error) {
  return TOOL_OUTCOME_UNCERTAIN.has(error?.code);
}

export function isEyraSessionFailure(error) {
  return ['AUTH_REQUIRED', 'INVALID_SESSION', 'SESSION_CHANGED'].includes(error?.code)
    || (error?.status === 401 && !isEyraToolOutcomeUncertain(error) && error?.code !== 'OPENAI_AUTH_FAILED');
}

function retryHint(error) {
  const seconds = error?.retryAfterSeconds;
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 && seconds <= 120
    ? Math.ceil(seconds) : null;
}

export function describeEyraFailure(error) {
  const code = typeof error?.code === 'string' ? error.code : '';
  const status = error?.status;
  // Known tool outcome codes take precedence over a generic transport status.
  if (isEyraToolOutcomeUncertain(error)) {
    if (code === 'TOOL_FOLLOWUP_RATE_LIMITED') {
      const seconds = retryHint(error);
      const wait = seconds !== null
        ? ' Wait about ' + seconds + ' seconds before asking EYRA to continue.' : ' Wait before asking EYRA to continue.';
      return 'A workspace action may already be saved. Inspect its record and run history before repeating any write.' + wait;
    }
    return 'An authorized workspace tool may have completed before the final analysis failed. Inspect its saved record and run history before requesting another write.';
  }
  if (isEyraSessionFailure(error)) {
    return 'Your EYRA session needs to be renewed. Sign in again before requesting a new analysis.';
  }
  if (code === 'OPENAI_QUOTA_EXHAUSTED') {
    return 'EYRA AI credits are exhausted. The service administrator must check OpenAI API billing; resending the question now will not restore credits.';
  }
  if (code === 'OPENAI_RATE_LIMITED') {
    const seconds = retryHint(error);
    const wait = seconds !== null
      ? ' The provider requested a delay of about ' + seconds + ' seconds.' : '';
    return 'The EYRA provider is temporarily rate-limited.' + wait + ' Try again later; previously retrieved source links remain available.';
  }
  if (code === 'PLAN_LIMIT_REACHED') {
    return 'The EYRA usage allowance for this plan has been reached. Check the account usage limits before sending another request.';
  }
  if (code === 'USAGE_CONTROLS_UNAVAILABLE') {
    return 'EYRA cannot currently verify its usage controls. The request was not processed; retry when the service is available.';
  }
  if (code === 'AI_PROVIDER_NOT_CONFIGURED' || code === 'OPENAI_NOT_CONFIGURED' || code === 'OPENAI_AUTH_FAILED') {
    return 'The EYRA AI provider is not configured correctly. An administrator must check the provider connection.';
  }
  if (code === 'AI_GATEWAY_NOT_CONFIGURED') {
    return 'EYRA AI Gateway is not configured correctly. An administrator must add the server-side Gateway key.';
  }
  if (code === 'AI_GATEWAY_AUTH_FAILED') {
    return 'EYRA AI Gateway rejected the request. An administrator must check the Gateway key, model access and credits.';
  }
  if (code === 'OPENAI_LIMIT_UNCLASSIFIED') {
    return 'EYRA received a provider limit response it could not classify. An administrator should check API usage and rate limits; source links remain available.';
  }
  if (code === 'PROMPT_TOO_LONG' || status === 413) {
    return 'The EYRA request exceeds the server input limit. Break the question into smaller parts; already retrieved source links are still available.';
  }
  if (code === 'EYRA_UNSUPPORTED_CITATION') {
    return 'The generated text cited a record absent from the retrieved sources. For scientific integrity the answer was withheld; inspect the original source links.';
  }
  if (code === 'EYRA_INCOMPLETE' || code === 'EYRA_STREAM_INCOMPLETE') {
    return 'EYRA stopped before it confirmed a complete response. Partial text was not treated as a finished scientific answer.';
  }
  if (status === 429) {
    return 'EYRA received a limit response whose cause is unknown. An administrator should check provider usage and account limits; do not assume waiting will resolve it.';
  }
  return 'EYRA could not finish the analysis. No complete AI response was confirmed; the source records below remain available for independent inspection.';
}
