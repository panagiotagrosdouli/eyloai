import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saveOwnedEyraInsight } from '../src/lib/eyra-insight-save.mjs';

const message = { role: 'eyra', content: '**Research finding**', mode: 'research' };
test('EYRA insight saves only through the initiating owner and verifies canonical fields', async () => {
  const repository = { async create(payload, ownerId) {
    assert.equal(ownerId, 'owner-a');
    assert.deepEqual(payload, { title: 'EYRA · Research finding', description: message.content, status: 'saved', source: 'eyra', category: 'research' });
    return { ...payload, id: 'idea-a', user_id: ownerId };
  } };
  assert.equal((await saveOwnedEyraInsight(repository, message, 'research', 'owner-a')).id, 'idea-a');
});
test('EYRA insight refuses absent owner before dispatching and rejects unverified write receipts', async () => {
  let dispatched = 0;
  const repository = { async create(payload, ownerId) { dispatched++; return { ...payload, id: 'idea-a', user_id: ownerId }; } };
  await assert.rejects(saveOwnedEyraInsight(repository, message, 'research', ''), /owned insight/);
  assert.equal(dispatched, 0);
  for (const patch of [{ id: '' }, { user_id: 'owner-b' }, { description: 'wrong' }]) {
    const bad = { async create(payload, ownerId) { return { ...payload, id: 'idea-a', user_id: ownerId, ...patch }; } };
    await assert.rejects(saveOwnedEyraInsight(bad, message, 'research', 'owner-a'), /could not be confirmed/);
  }
  await assert.rejects(saveOwnedEyraInsight({ async create() { return null; } }, message, 'research', 'owner-a'), /could not be confirmed/);
});
test('EYRA UI prevents parallel insight saves and ignores obsolete operation completions', () => {
  const source = readFileSync(new URL('../src/components/eyra/EyraCommandCenter.jsx', import.meta.url), 'utf8');
  assert.match(source, /conversationOwner !== owner \|\| ownerRef\.current !== owner \|\| insightWriteRef\.current/);
  assert.match(source, /await saveOwnedEyraInsight\(base44\.entities\.Idea, msg, activeMode, owner\)/);
  assert.match(source, /if \(isCurrent\(\)\) setSavedMessageIds/);
  assert.match(source, /insightWriteRef\.current === operation && ownerRef\.current === owner && historyEpochRef\.current === epoch/);
  assert.match(source, /insightWriteRef\.current = null; setSavingMessageId\(null\)/);
});
