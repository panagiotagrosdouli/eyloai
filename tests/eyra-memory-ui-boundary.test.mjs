import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/eyra/EyraMemoryManager.jsx', import.meta.url), 'utf8');
const transport = readFileSync(new URL('../src/lib/eyra-memory-owner.mjs', import.meta.url), 'utf8');

test('EYRA memory scopes component state to the active account and cancels abandoned operations', () => {
  assert.match(source, /key=\{user\?\.id \|\| 'anonymous'\} accountId=\{user\?\.id\}/);
  assert.match(source, /operation\.current\?\.abort\(\)/);
  assert.match(source, /if \(!accountId \|\| operation\.current\) return/);
  assert.match(source, /if \(operation\.current === controller\)/);
  assert.match(source, /if \(!signal\.aborted\)/);
});
test('EYRA memory verifies identity after each operation before state changes', () => {
  assert.match(source, /expectedUserId: accountId, signal/);
  assert.equal((source.match(/await ownerSession\(signal\);\s*signal\.throwIfAborted\(\);/g) || []).length, 4);
  assert.match(transport, /id !== null && row\.id !== id/);
  assert.match(source, /await readMemory\(\{ owner, memory \}, signal\);\s*signal\.throwIfAborted\(\);\s*setNotice/);
});
test('EYRA memory does not expose raw errors and respects revoked consent when editing', () => {
  assert.doesNotMatch(source, /error\?\.message/);
  assert.match(source, /if \(!next\) \{ setContent\(''\); setEditingId\(null\); \}/);
  assert.match(source, /disabled=\{busy \|\| !enabled\} onClick=\{\(\) => \{ setEditingId\(row\.id\)/);
});
test('EYRA memory pins requests to the initiating account with a bounded signal', () => {
  assert.match(source, /sessionRequest\(url, init,/);
  assert.match(source, /invalidateAuthentication, expectedUserId/);
  assert.match(source, /AbortSignal\.any\(\[signal, AbortSignal\.timeout\(15000\)\]\)/);
  assert.doesNotMatch(source, /client\.(?:from|rpc)\(/);
  assert.match(transport, /signal, cache: 'no-store', redirect: 'error'/);
  assert.match(transport, /\}, ownerId\);/);
  assert.match(source, /value=\{category\}[^\n]*disabled=\{busy \|\| !enabled \|\| ownerId !== accountId\}/);
});
test('memory view validates bounded records and consent before displaying them', () => {
  assert.match(transport, /verifyMemoryView\(preference\[0\] \?\? null, saved, ownerId\)/);
  assert.match(transport, /verifyMemoryConsent\(data, ownerId, enabled\)/);
  assert.match(transport, /limit: String\(MEMORY_LIST_LIMIT\)/);
  assert.match(source, /Showing the latest 50 memory entries/);
});
