import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/eyra/EyraMemoryManager.jsx', import.meta.url), 'utf8');

test('EYRA memory scopes component state to the active account and cancels abandoned operations', () => {
  assert.match(source, /key=\{user\?\.id \|\| 'anonymous'\} accountId=\{user\?\.id\}/);
  assert.match(source, /operation\.current\?\.abort\(\)/);
  assert.match(source, /if \(!accountId \|\| operation\.current\) return/);
  assert.match(source, /if \(operation\.current === controller\)/);
  assert.match(source, /if \(!signal\.aborted\)/);
});

test('EYRA memory verifies identity after each database response and before state changes', () => {
  assert.match(source, /expectedUserId: accountId, signal/);
  assert.equal((source.match(/await ownerSession\(signal\);\s*signal\.throwIfAborted\(\);/g) || []).length, 4);
  assert.match(source, /\(editingId && data\.id !== editingId\)/);
  assert.match(source, /await readMemory\(\{ owner, client \}, signal\);\s*signal\.throwIfAborted\(\);\s*setNotice/);
});

test('EYRA memory does not expose raw errors and respects revoked consent when editing', () => {
  assert.doesNotMatch(source, /error\?\.message/);
  assert.match(source, /if \(!next\) \{ setContent\(''\); setEditingId\(null\); \}/);
  assert.match(source, /disabled=\{busy \|\| !enabled\} onClick=\{\(\) => \{ setEditingId\(row\.id\)/);
});

test('EYRA memory propagates account-scoped cancellation to all five database requests', () => {
  assert.equal((source.match(/\.abortSignal\(signal\)/g) || []).length, 5);
  assert.match(source, /\.rpc\('set_eyra_memory_consent', \{ p_enabled: next \}\)\.abortSignal\(signal\)/);
  assert.match(source, /\.select\('id'\)\.abortSignal\(signal\)/);
  assert.match(source, /value=\{category\}[^\n]*disabled=\{busy \|\| !enabled \|\| ownerId !== accountId\}/);
});

test('memory view validates bounded records and consent before displaying them', () => {
  assert.match(source, /verifyMemoryView\(preference.data, saved.data, owner\)/);
  assert.match(source, /verifyMemoryConsent\(data, owner, next\)/);
  assert.match(source, /limit\(MEMORY_LIST_LIMIT\)/);
  assert.match(source, /Showing the latest 50 memory entries/);
});
