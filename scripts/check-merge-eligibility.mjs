// A separate merge-eligibility signal, not release approval or branch protection.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function assessMergeEligibility(event) {
  const pr = event?.pull_request;
  if (!pr || pr.state !== 'open' || pr.base?.ref !== 'main'
      || typeof pr.draft !== 'boolean' || typeof pr.title !== 'string'
      || !pr.title.trim() || typeof pr.head?.ref !== 'string' || !pr.head.ref.trim()) {
    return { eligible: false, reason: 'invalid_pull_request_metadata' };
  }
  // qa/ is reserved for evidence-only branches; rename a real implementation
  // onto a reviewed implementation branch rather than relabelling a QA run.
  const title = pr.title.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const branch = pr.head.ref.normalize('NFKC').toLowerCase();
  if (/(?:^| )(?:test only|do not merge|dont merge|don t merge)(?: |$)/.test(title)
      || branch.startsWith('qa/') || branch.startsWith('test-only/')) {
    return { eligible: false, reason: 'test_only_pull_request' };
  }
  if (pr.draft) return { eligible: false, reason: 'draft_pull_request' };
  return { eligible: true, reason: 'not_marked_test_only_or_draft' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = assessMergeEligibility(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')));
    console.log(`Merge eligibility: ${result.reason}`);
    if (!result.eligible) process.exitCode = 1;
  } catch {
    console.error('Merge eligibility: invalid_or_unavailable_event');
    process.exitCode = 1;
  }
}
