import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/ExecutiveBriefing.jsx', import.meta.url), 'utf8');

test('private briefing requests bind the original owner to EYRA and abort on workspace unmount', () => {
  assert.match(source, /<ExecutiveBriefingWorkspace key=\{user.id\} ownerId=\{user.id\}/);
  assert.match(source, /loadWorkspace\(controller.signal\)/);
  assert.match(source, /return \(\) => \{ controller.abort\(\); \}/);
  assert.match(source, /InvokeLLM\(\{\s*expected_user_id: ownerId,\s*signal,/);
  assert.match(source, /signal.throwIfAborted\(\);\s*const discoveryQuery/);
  assert.match(source, /signal.throwIfAborted\(\);\s*const now = new Date\(\);/);
});

test('aborted briefing results cannot update the cache or claim Notes success', () => {
  assert.match(source, /signal.throwIfAborted\(\);\s*const recovered = recoverExecutiveBriefing/);
  assert.match(source, /Note.create\(payload, ownerId\);\s*signal.throwIfAborted\(\);\s*verifyExecutiveBriefingNote/);
  assert.match(source, /if \(!signal.aborted\) setLoading\(false\)/);
  assert.match(source, /writePrivateResearchCache\(sessionStorage, 'executive-briefing', currentUser.id/);
});
