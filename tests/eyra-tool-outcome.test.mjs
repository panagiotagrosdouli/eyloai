import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatEyraMemoryReceipt,
  formatEyraToolFailure,
  formatUnverifiedEyraToolAction,
  hasEyraWriteReceipt,
} from '../src/lib/eyra-tool-outcome.mjs';

test('memory search receipts reveal use without echoing private entries', () => {
  const action = {
    tool: 'memory.search', status: 'succeeded', result: [{
      id: '20000000-0000-4000-8000-000000000001', category: 'preference',
      content: 'Private memory entry that must not be echoed.',
      provenance: 'user_asserted_not_verified_scientific_evidence',
      relevance: 0.8, expires_at: '2027-03-01T00:00:00.000Z',
    }],
  };
  const receipt = formatEyraMemoryReceipt(action);
  assert.match(receipt, /Searched 1 consented long-term memory entry/);
  assert.match(receipt, /your assertions, not verified evidence/);
  assert.match(receipt, /Review, edit, or delete EYRA Memory/);
  assert.doesNotMatch(receipt, /Private memory entry/);
});

test('memory search receipts verify empty and malformed tool results', () => {
  const empty = formatEyraMemoryReceipt({ tool: 'memory.search', status: 'succeeded', result: [] });
  assert.match(empty, /No saved memory entries matched/);
  assert.match(empty, /\/tools\/memory/);
  const malformed = formatEyraMemoryReceipt({
    tool: 'memory.search', status: 'succeeded', result: [{ content: 'Do not echo this.' }],
  });
  assert.match(malformed, /could not be verified/);
  assert.doesNotMatch(malformed, /Do not echo this/);
  assert.equal(formatEyraMemoryReceipt({ tool: 'memory.search', status: 'failed' }), null);
});

const validRecordId = 'f6a2b2f3-3f8e-4e33-8eac-9f3c3cf5f152';

test('only persisted project and paper writes with verified UUID receipts count as saved', () => {
  assert.equal(hasEyraWriteReceipt({
    tool: 'project.create',
    status: 'succeeded',
    result: { id: validRecordId, verified: true },
  }), true);
  assert.equal(hasEyraWriteReceipt({
    tool: 'library.save_paper',
    status: 'succeeded',
    result: { id: validRecordId, verified: true },
  }), true);
});

test('missing, malformed, unverified, foreign-tool, or unconfirmed receipts cannot claim a saved write', () => {
  const cases = [
    { tool: 'project.create', status: 'succeeded', result: {} },
    { tool: 'project.create', status: 'succeeded', result: { id: validRecordId } },
    { tool: 'project.create', status: 'succeeded', result: { id: validRecordId, verified: false } },
    { tool: 'project.create', status: 'succeeded', result: { id: 'project-1', verified: true } },
    { tool: 'project.create', status: 'pending', result: { id: validRecordId, verified: true } },
    { tool: 'project.delete', status: 'succeeded', result: { id: validRecordId, verified: true } },
    { tool: 'PROJECT.CREATE', status: 'succeeded', result: { id: validRecordId, verified: true } },
    { tool: 'project.create', status: 'succeeded', result: { id: '00000000-0000-0000-0000-000000000000', verified: true } },
  ];

  for (const action of cases) assert.equal(hasEyraWriteReceipt(action), false);
});

test('unknown and missing tool outcomes are described as unconfirmed', () => {
  for (const action of [{ tool: 'project.create', status: 'pending' }, {}]) {
    assert.match(formatUnverifiedEyraToolAction(action), /Outcome not confirmed/);
  }

  assert.match(
    formatUnverifiedEyraToolAction({ tool: 'project.create', status: 'succeeded' }),
    /result details could not be verified/i,
  );
});

test('tool failures do not expose untrusted upstream error text', () => {
  const secretError = 'private paper text https://provider.example/?token=secret';
  const message = formatEyraToolFailure({
    tool: 'library.save_paper',
    status: 'failed',
    error: secretError,
  });

  assert.match(message, /library\.save_paper failed/);
  assert.doesNotMatch(message, /private paper text|provider\.example|secret/);
});

test('receipt-less failed and uncertain writes retain their explicit outcome', () => {
  for (const tool of ['project.create', 'library.save_paper']) {
    const failed = formatUnverifiedEyraToolAction({ tool, status: 'failed', error: 'private upstream details' });
    assert.match(failed, /failed/);
    assert.doesNotMatch(failed, /still be pending|private upstream details/);
    const uncertain = formatUnverifiedEyraToolAction({ tool, status: 'needs_review', error: 'private upstream details' });
    assert.match(uncertain, /manual review required/);
    assert.doesNotMatch(uncertain, /still be pending|private upstream details/);
  }
});

test('memory receipts reject sparse, duplicate and incorrectly typed entries without leaking content', () => {
  const row = { id: '20000000-0000-4000-8000-000000000001', category: 'preference', content: 'private value', provenance: 'user_asserted_not_verified_scientific_evidence', relevance: 0.8, expires_at: '2027-03-01T00:00:00.000Z' };
  for (const result of [Array(1), [row, {...row}], [{...row, id: [row.id]}], [{...row, expires_at: 2027}], [null]]) {
    const receipt = formatEyraMemoryReceipt({tool: 'memory.search', status: 'succeeded', result});
    assert.match(receipt, /could not be verified/);
    assert.doesNotMatch(receipt, /private value/);
  }
});
