import test from 'node:test';
import assert from 'node:assert/strict';
import { proposalExportLines, createResearchProposalDocx, createResearchProposalPdf } from '../src/lib/research-proposal-formatted-export.mjs';
test('proposal export retains Greek content and citation URL', async () => {
  const text = '# Πρόταση\n\n## Μεθοδολογία\n- **Researcher edited:** Δείγμα\n  Sources: [Article](<https://doi.org/10.1000/example>)';
  const lines = proposalExportLines(text);
  assert.equal(lines[0].level, 1);
  assert.ok(lines.some(line => line.text.includes('Δείγμα')));
  assert.ok(lines.some(line => line.text.includes('https://doi.org/10.1000/example')));
  const blob = await createResearchProposalDocx(text);
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer()).slice(0, 2)], [80, 75]);
  await assert.rejects(createResearchProposalPdf(text), /Unicode fonts/);
});
