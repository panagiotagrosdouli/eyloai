import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { probeReleaseTarget, probeScholarlyProviders } from '../src/lib/deployment-probe.mjs';

try {
  const { values, positionals } = parseArgs({
    options: { 'all-sources': { type: 'boolean' }, 'identity-only': { type: 'boolean' }, 'without-billing': { type: 'boolean' }, commit: { type: 'string' } },
    allowPositionals: true,
    strict: true,
  });
  if (positionals.length > 1 || (values['identity-only'] && values['without-billing']) || (values['all-sources'] && (values['identity-only'] || values['without-billing']))) throw new Error('Unsupported probe arguments.');
  const baseUrl = positionals[0] || 'https://eyloai.vercel.app';
  const expectedCommit = values.commit ?? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const result = values['all-sources']
    ? await probeScholarlyProviders({ baseUrl, expectedCommit })
    : await probeReleaseTarget({ baseUrl, expectedCommit, mode: values['identity-only'] ? 'identity-only' : 'smoke', billingRequired: !values['without-billing'] });
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.decision === 'PROBE_PASSED' ? 0 : 1;
} catch {
  console.error('Read-only deployment probe failed. Supply a clean HTTPS origin and an exact candidate commit. No operation or release is authorized.');
  process.exitCode = 1;
}
