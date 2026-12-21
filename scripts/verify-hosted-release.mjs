import { pathToFileURL } from 'node:url';

const SHA = /^[a-f0-9]{40}$/i;
const DEFAULT_ORIGIN = 'https://eyloai.vercel.app';
const CAPABILITY_NAMES = Object.freeze(['ai','contact','billing']);
const isPlain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const MAX_RESPONSE_BYTES = 64 * 1024;
const shaOrNull = value => typeof value === 'string' && SHA.test(value) ? value : null;

export async function readJson(fetchImpl, url, path, timeoutMs) {
  const response = await fetchImpl(new URL(path, url), {
    method: 'GET', redirect: 'error', cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok || (response.url && new URL(response.url).origin !== url.origin) ||
      !/^application[/]json(?:\s*;|\s*$)/i.test(String(response.headers?.get?.('content-type') || ''))) {
    await response.body?.cancel().catch(() => {});
    throw new Error('Invalid public response');
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Response body unavailable');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '', size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > MAX_RESPONSE_BYTES) throw new Error('Response exceeds limit');
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    const value = JSON.parse(text);
    if (!isPlain(value)) throw new Error('Invalid public response');
    return value;
  } finally { await reader.cancel().catch(() => {}); }
}

export async function checkHostedRelease({
  expectedSha, origin = DEFAULT_ORIGIN, fetchImpl = fetch, timeoutMs = 8000,
} = {}) {
  if (!shaOrNull(expectedSha)) throw new Error('An exact 40-character reviewed commit SHA is required.');
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Expected a clean HTTPS origin, without credentials, path or query.');
  }
  const report = { target: url.origin, expected_sha: expectedSha, results: {}, decision: 'NO_GO' };
  const safeRead = async (label, path, summarize) => {
    try {
      report.results[label] = summarize(await readJson(fetchImpl, url, path, timeoutMs));
    } catch {
      report.results[label] = { ok: false, error: 'Public endpoint unavailable or returned an invalid response' };
    }
  };
  const manifest = value => ({ ok: value.git_commit === expectedSha, reported_sha: shaOrNull(value.git_commit) });
  const deployment = value => ({
    ok: value.deployment_sha === expectedSha && value.environment === 'production' && value.provenance_verified === true,
    environment: value.environment === 'production' ? 'production' : 'unexpected',
    reported_sha: shaOrNull(value.deployment_sha),
  });
  await Promise.all([
    safeRead('manifest', '/release.json', manifest),
    safeRead('deployment', '/api/deployment-status', deployment),
  ]);
  const capabilitySnapshot = value => ({
    ok: CAPABILITY_NAMES.every(name => typeof value[name] === 'boolean'),
    ai: value.ai === true, contact: value.contact === true, billing: value.billing === true,
  });
  if (report.results.manifest.ok && report.results.deployment.ok) {
    await safeRead('capabilities', '/api/capabilities', capabilitySnapshot);
    await safeRead('postflight_capabilities', '/api/capabilities', capabilitySnapshot);
    report.results.capability_consistency = {
      ok: report.results.capabilities.ok === true && report.results.postflight_capabilities.ok === true
        && CAPABILITY_NAMES.every(name => report.results.capabilities[name] === report.results.postflight_capabilities[name]),
    };
    await Promise.all([
      safeRead('postflight_manifest', '/release.json', manifest),
      safeRead('postflight_deployment', '/api/deployment-status', deployment),
    ]);
  } else {
    report.results.capabilities = { ok: false, skipped: true };
  }
  report.decision = ['manifest', 'deployment', 'capabilities', 'postflight_capabilities', 'capability_consistency', 'postflight_manifest', 'postflight_deployment']
    .every(label => report.results[label]?.ok === true)
    ? 'PUBLIC_PROVENANCE_VERIFIED' : 'NO_GO';
  report.note = 'Read-only public health check only. This NEVER verifies live EYRA generation, contact inbox delivery, private data isolation, payments or readiness for external pilots.';
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const expectedSha = process.argv[2] || process.env.EYLO_EXPECTED_SHA;
  try {
    const result = await checkHostedRelease({ expectedSha });
    console.log(JSON.stringify(result,null,2));
    if (result.decision !== 'PUBLIC_PROVENANCE_VERIFIED') process.exitCode = 1;
  } catch {
    console.error('Hosted release probe failed safely. Supply an exact reviewed commit SHA.');
    process.exitCode = 1;
  }
}
