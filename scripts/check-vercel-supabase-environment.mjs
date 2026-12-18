import { inspectVercelSupabaseEnvironment } from '../server/vercel-supabase-environment.mjs';

const result = inspectVercelSupabaseEnvironment();
const ignoreMode = process.argv.includes('--vercel-ignore');

if (result.safe) {
  if (!ignoreMode) console.log(`Vercel ${result.target} Supabase identity check passed.`);
  // Vercel continues a deployment when its ignored-build command exits nonzero.
  if (ignoreMode) process.exitCode = 1;
} else if (ignoreMode && result.target === 'preview') {
  console.error(`PREVIEW_BUILD_SKIPPED: staging Supabase identity is not verified. Missing: ${result.missing.join(', ') || 'none'}; invalid: ${result.invalid.join(', ') || 'none'}.`);
  // Vercel's supported ignored-build mechanism skips this unsafe Preview.
  process.exitCode = 0;
} else {
  console.error(`Unsafe Vercel ${result.target} Supabase configuration. Missing: ${result.missing.join(', ') || 'none'}; invalid: ${result.invalid.join(', ') || 'none'}.`);
  process.exitCode = 1;
}
