import { parseArxivFeed } from './arxiv-feed.js';

// Public GET probes only: identity/configuration evidence, never authorization
// for hosted writes, migrations, live payments or a production release.
const SHA = /^[a-f0-9]{40}$/i;
const CAPABILITIES = ['ai', 'contact', 'billing', 'scheduled_monitoring', 'institution_analytics'];
const DISCOVERY_PATH = '/api/discovery?provider=openalex_works&q=climate%20adaptation&limit=1';
const DISCOVERY_ERROR_CODES = new Set([
  'DISCOVERY_RATE_LIMIT_UNAVAILABLE', 'DISCOVERY_RATE_LIMITED', 'SOURCE_RESPONSE_TOO_LARGE',
  'SOURCE_TIMEOUT', 'SOURCE_RATE_LIMITED', 'SOURCE_UNAVAILABLE', 'SOURCE_REQUEST_FAILED',
  'PROVIDER_COORDINATION_UNAVAILABLE', 'SOURCE_COORDINATION_DEFERRED', 'INVALID_SOURCE_RESPONSE',
]);
class PublicProbeError extends Error {}

async function jsonBody(response) {
  if (!/application\/json\b/i.test(response.headers.get('content-type') || '')) {
    await response.body?.cancel().catch(() => {});
    throw new PublicProbeError('Expected JSON; a successful HTML SPA fallback is not an API response.');
  }
  const text = await boundedText(response);
  let value;
  try { value = JSON.parse(text); } catch { throw new PublicProbeError('Server did not return valid JSON.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new PublicProbeError('Expected a JSON object.');
  return value;
}

async function boundedText(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new PublicProbeError('Response body unavailable.');
  const decoder = new TextDecoder(); let size = 0; let text = '';
  try {
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 65536) throw new PublicProbeError('Public probe response exceeds the 64 KiB budget.');
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    return text;
  } finally { await reader.cancel().catch(() => {}); }
}
export async function probeReleaseTarget({ baseUrl, expectedCommit, fetcher = fetch, mode = 'smoke', billingRequired = true }) {
  if (mode !== 'smoke' && mode !== 'identity-only') throw new Error('Unsupported public probe mode.');
  if (typeof billingRequired !== 'boolean' || (mode === 'identity-only' && !billingRequired)) throw new Error('Billing requirements apply only to a full smoke probe.');
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || (base.pathname !== '/' && base.pathname !== '')) throw new Error('Use a public HTTPS origin without credentials, paths or query parameters.');
  if (typeof expectedCommit !== 'string' || !SHA.test(expectedCommit)) throw new Error('An exact reviewed commit is required.');
  const identityOnly = mode === 'identity-only';
  const identityPaths = ['/release.json', '/api/deployment-status'];
  const readPaths = paths => Promise.all(paths.map(async path => {
    let status = null;
    try {
      const response = await fetcher(new URL(path, base), { headers: { accept: 'application/json' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
      status = response.status;
      if (response.url && new URL(response.url).origin !== base.origin) {
        await response.body?.cancel().catch(() => {});
        throw new PublicProbeError('Cross-origin redirect cannot establish target identity.');
      }
      if (!response.ok) {
        let code = '';
        if (path === DISCOVERY_PATH) {
          try { const body = await jsonBody(response); if (DISCOVERY_ERROR_CODES.has(body.code)) code = ` (${body.code})`; }
          catch { /* Do not reflect raw provider errors or HTML in reports. */ }
        } else await response.body?.cancel().catch(() => {});
        throw new PublicProbeError(`Public endpoint HTTP ${response.status}${code}.`);
      }
      return { path, status: response.status, value: await jsonBody(response), error: null };
    } catch (error) { return { path, status, value: null, error: error?.name === 'TimeoutError' ? 'Public probe timed out.' : error instanceof PublicProbeError ? error.message : 'Public endpoint unavailable.' }; }
  }));
  const identify = ([manifest, deployment]) => {
    const manifestSha = typeof manifest.value?.git_commit === 'string' && SHA.test(manifest.value.git_commit) ? manifest.value.git_commit : null;
    const deploymentSha = typeof deployment.value?.deployment_sha === 'string' && SHA.test(deployment.value.deployment_sha) ? deployment.value.deployment_sha : null;
    return { manifestSha, deploymentSha, verified: manifestSha === expectedCommit && deploymentSha === expectedCommit && deployment.value?.provenance_verified === true };
  };
  const initialReads = await readPaths(identityPaths);
  const initial = identify(initialReads);
  const issues = initialReads.filter(read => read.error).map(read => `${read.path}: ${read.error}`);
  if (!initial.verified) issues.push('Browser manifest and server deployment provenance do not establish the reviewed commit.');
  // Never consume discovery quota on a target that does not match the candidate.
  const smokeAttempted = !identityOnly && initial.verified;
  const sampleReads = smokeAttempted ? await readPaths(['/api/capabilities', DISCOVERY_PATH]) : [];
  const [capabilities, discovery] = sampleReads;
  issues.push(...sampleReads.filter(read => read.error).map(read => `${read.path}: ${read.error}`));
  // Bracket the sample so a deployment change or unavailable postflight fails closed.
  const finalReads = smokeAttempted ? await readPaths(identityPaths) : [];
  const final = smokeAttempted ? identify(finalReads) : null;
  if (final && !final.verified) issues.push('Deployment identity could not be re-established after the smoke sample.');
  issues.push(...finalReads.filter(read => read.error).map(read => `Postflight ${read.path}: ${read.error}`));
  const identityVerified = initial.verified && (!smokeAttempted || final.verified);
  const flags = !smokeAttempted ? null : Object.fromEntries(CAPABILITIES.map(key => [
    key, typeof capabilities?.value?.[key] === 'boolean' ? capabilities.value[key] : null,
  ]));
  const requiredCapabilities = identityOnly ? [] : billingRequired ? ['ai', 'contact', 'billing'] : ['ai', 'contact'];
  let discoveryAvailable = null;
  if (flags) {
    if (Object.values(flags).some(value => value === null)) issues.push('Capabilities response does not match the public boolean contract.');
    for (const key of requiredCapabilities) if (flags[key] !== true) issues.push(`${key} is not reported configured; real provider acceptance is still required even when configured.`);
    discoveryAvailable = !discovery?.error && Array.isArray(discovery?.value?.results)
      && discovery.value.results.some(record => typeof record?.id === 'string' && record.id.trim().length > 0
        && typeof record.title === 'string' && record.title.trim().length > 0);
    if (!discoveryAvailable && !discovery?.error) issues.push('Discovery did not return a scholarly record for the public smoke query.');
  }
  const limits = 'This does not verify project ownership, Auth, RLS, Storage, scientific relevance, legal acceptance or authorize any write.';
  return { schema_version: 1, scope: 'public-readonly', probe_mode: mode, target_origin: base.origin, expected_commit: expectedCommit, observed_manifest_sha: initial.manifestSha, observed_deployment_sha: initial.deploymentSha,
    postflight_manifest_sha: final?.manifestSha ?? null, postflight_deployment_sha: final?.deploymentSha ?? null,
    smoke_attempted: smokeAttempted, identity_verified: identityVerified, configured_capabilities: flags, discovery_available: discoveryAvailable,
    required_capabilities: requiredCapabilities, excluded_capabilities: identityOnly ? CAPABILITIES.slice() : billingRequired ? [] : ['billing'],
    decision: issues.length ? 'PROBE_FAILED' : 'PROBE_PASSED',
    market_readiness_proven: false, production_authorized: false,
    note: (identityOnly ? 'Public GET manifest and server provenance only. Capabilities and scholarly discovery were not run. '
      : smokeAttempted ? 'Public GET identity/configuration and one scholarly smoke query only. The query consumes normal discovery quota. '
        : 'Smoke sample skipped because the initial deployment identity was not established. ') + limits,
    endpoints: [
      ...initialReads.map(({ path, status, error }) => ({ path, status, error, phase: 'preflight' })),
      ...sampleReads.map(({ path, status, error }) => ({ path, status, error, phase: 'sample' })),
      ...finalReads.map(({ path, status, error }) => ({ path, status, error, phase: 'postflight' })),
    ], issues };
}

const SOURCE_PROBES = ['openalex_works', 'crossref', 'europe_pmc', 'arxiv', 'semantic_scholar'];
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
function hasSourceRecord(provider, value) {
  if (provider === 'arxiv') return Array.isArray(value) && value.some(row => nonempty(row?.id) && nonempty(row?.title));
  if (provider === 'openalex_works') return Array.isArray(value?.results) && value.results.some(row => nonempty(row?.id) && nonempty(row?.title));
  if (provider === 'crossref') return Array.isArray(value?.message?.items) && value.message.items.some(row => nonempty(row?.DOI) && Array.isArray(row.title) && row.title.some(nonempty));
  if (provider === 'europe_pmc') return Array.isArray(value?.resultList?.result) && value.resultList.result.some(row => (nonempty(row?.id) || nonempty(row?.pmid)) && nonempty(row?.title));
  return Array.isArray(value?.data) && value.data.some(row => nonempty(row?.paperId) && nonempty(row?.title));
}

/** Explicit, low-volume diagnostic: one GET per provider, no retries or user data.
 * Identity checks bracket the sample. This is not a relevance or release gate.
 */
export async function probeScholarlyProviders({ baseUrl, expectedCommit, fetcher = fetch }) {
  const identity = await probeReleaseTarget({ baseUrl, expectedCommit, fetcher, mode: 'identity-only' });
  const result = {
    scope: 'public-provider-diagnostic', expected_commit: expectedCommit,
    target_origin: identity.target_origin, identity_verified: false,
    providers: [], decision: 'PROBE_FAILED', production_authorized: false,
    market_readiness_proven: false,
    note: 'One fixed public query per source; no retries. This consumes normal discovery quota and does not verify relevance, authenticated access or sustained provider health.',
  };
  if (!identity.identity_verified || identity.decision !== 'PROBE_PASSED') {
    return { ...result, issues: identity.issues, providers: SOURCE_PROBES.map(provider => ({ provider, status: null, outcome: 'not_tested', code: null })) };
  }
  for (const provider of SOURCE_PROBES) {
    let status = null, code = null, outcome = 'unavailable';
    try {
      const url = new URL('/api/discovery', identity.target_origin);
      url.searchParams.set('provider', provider);
      url.searchParams.set('q', 'climate adaptation');
      url.searchParams.set('limit', '1');
      const response = await fetcher(url, { headers: { accept: provider === 'arxiv' ? 'application/atom+xml' : 'application/json' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
      status = response.status;
      if (response.url && new URL(response.url).origin !== identity.target_origin) {
        await response.body?.cancel().catch(() => {});
        throw new PublicProbeError('Cross-origin redirect');
      }
      if (!response.ok) {
        try { const body = await jsonBody(response); if (DISCOVERY_ERROR_CODES.has(body.code)) code = body.code; } catch { /* No raw body in report. */ }
      } else {
        let value;
        if (provider === 'arxiv') {
          if (!/^(application\/(atom\+xml|xml)|text\/xml)\b/i.test(response.headers.get('content-type') || '')) {
            await response.body?.cancel().catch(() => {});
            throw new PublicProbeError('Unexpected Atom content type');
          }
          const xml = await boundedText(response);
          if (/<!DOCTYPE|<!ENTITY/i.test(xml) || !/<(?:[\w.-]+:)?feed(?:\s|>)/i.test(xml) || !/<\/(?:[\w.-]+:)?feed\s*>\s*$/i.test(xml)) throw new PublicProbeError('Invalid Atom envelope');
          value = parseArxivFeed(xml);
        } else value = await jsonBody(response);
        outcome = hasSourceRecord(provider, value) ? 'record_returned' : 'no_verified_record';
      }
    } catch (error) {
      outcome = error?.name === 'TimeoutError' ? 'timeout' : 'unavailable';
    }
    result.providers.push({ provider, status, outcome, code });
  }
  const after = await probeReleaseTarget({ baseUrl, expectedCommit, fetcher, mode: 'identity-only' });
  result.identity_verified = after.identity_verified && after.decision === 'PROBE_PASSED';
  result.issues = result.identity_verified ? [] : ['Deployment identity could not be re-established after the sample.'];
  if (result.identity_verified && result.providers.every(row => row.outcome === 'record_returned')) result.decision = 'PROBE_PASSED';
  return result;
}
