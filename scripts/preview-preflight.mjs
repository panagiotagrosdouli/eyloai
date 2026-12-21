import { readJson } from './verify-hosted-release.mjs';
import { validateMeetingsStagingTarget } from '../src/lib/meetings-e2e-target.mjs';
import { pathToFileURL } from 'node:url';

// This guard checks public provenance before loading any authenticated state.
// Approval of the immutable deployment URL and database remains independent.
export async function requirePreview(target, sha = process.env.EYLO_EXPECTED_SHA, fetchImpl = fetch) {
  if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha)) throw new Error('Exact reviewed EYLO_EXPECTED_SHA required.');
  try {
    const read = path => readJson(fetchImpl, target, path, 8000);
    const identity = async () => {
      const [manifest, status] = await Promise.all([read('/release.json'), read('/api/deployment-status')]);
      if (manifest.git_commit !== sha || status.environment !== 'preview'
        || status.deployment_sha !== sha || status.provenance_verified !== true) throw new Error();
    };
    await identity();
    const flags = await read('/api/capabilities');
    if (!['ai', 'billing', 'contact'].every(key => typeof flags[key] === 'boolean')) throw new Error();
    await identity();
  } catch {
    throw new Error('Preview provenance or capabilities unavailable, inconsistent or mismatched. Refusing authenticated tests.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = validateMeetingsStagingTarget(process.env.EYLO_E2E_BASE_URL, process.env.EYLO_E2E_ALLOWED_HOST);
  await requirePreview(target);
  console.log('Preview provenance and capability shape verified. Hosted functionality still requires acceptance.');
}
