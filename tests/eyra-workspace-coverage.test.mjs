import test from 'node:test';
import assert from 'node:assert/strict';
import { formatWorkspaceCoverage } from '../src/lib/eyra-workspace-coverage.mjs';

test('partial EYRA workspace context names unavailable sources without implying empty data', () => {
  const coverage = formatWorkspaceCoverage('partial', [
    { source: 'papers', message: 'private backend error details' },
    { source: 'papers', message: 'duplicate warning' },
    { source: 'unknown-source', message: 'ignore' },
  ]);

  assert.match(coverage, /PARTIAL/);
  assert.match(coverage, /Unavailable reads: papers\./);
  assert.match(coverage, /do not interpret their missing records as evidence/);
  assert.doesNotMatch(coverage, /private backend error|unknown-source/);
});

test('fully loaded and warning-free profiles report complete requested-source coverage', () => {
  assert.equal(
    formatWorkspaceCoverage('ready', []),
    'Workspace source coverage: all requested sources loaded.',
  );
});
