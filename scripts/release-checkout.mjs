import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';

/** A compatible evidence ledger must not approve a different local source tree.
 * This is a local hygiene check, not a build attestation or remote verification.
 */
export function releaseCheckoutIssues(expectedCommit, cwd = process.cwd()) {
  const git = args => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    if (typeof expectedCommit !== 'string' || !/^[a-f0-9]{40}$/.test(expectedCommit)) return ['Invalid reviewed Git commit.'];
    if (realpathSync(git(['rev-parse', '--show-toplevel']).trim()) !== realpathSync(cwd)) return ['Run the release gate from the repository root.'];
    if (git(['rev-parse', 'HEAD']).trim() !== expectedCommit) return ['The checkout no longer matches the reviewed commit.'];
    // Git status ignores assume-unchanged and skip-worktree entries. Reject
    // these index flags even if the working tree appears clean.
    if (git(['ls-files', '-v', '-z']).split('\0').some(entry => /^[a-zS] /.test(entry))) return ['The checkout contains assume-unchanged or skip-worktree index entries. Use a full, unmasked candidate checkout.'];
    if (git(['status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none']).length) return ['The checkout contains staged, unstaged or untracked changes. Use a clean candidate checkout and keep evidence outside it.'];
    if (git(['rev-parse', 'HEAD']).trim() !== expectedCommit) return ['The checkout changed during release verification.'];
    return [];
  } catch {
    return ['Local Git checkout identity could not be verified.'];
  }
}

export function requireCleanReleaseCheckout(result, expectedCommit, cwd = process.cwd()) {
  // Preserve all negative-gate diagnostics. Only a potentially ready decision
  // needs this additional check; this helper never upgrades a decision.
  if (result.decision !== 'READY_FOR_OWNER_REVIEW') return result;
  const checkout_issues = releaseCheckoutIssues(expectedCommit, cwd);
  return { ...result, checkout_issues, decision: checkout_issues.length ? 'NO-GO' : result.decision, production_authorized: false };
}
