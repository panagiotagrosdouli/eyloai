import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../src/pages/GrantBuilder.jsx', import.meta.url), 'utf8');
const service = readFileSync(new URL('../src/lib/grant-applications.js', import.meta.url), 'utf8');

test('grant workspace remounts on owner changes and scopes both collection reads', () => {
  assert.match(page, /status !== 'authenticated'/);
  assert.match(page, /<GrantBuilderWorkspace key=\{user.id\} ownerId=\{user.id\}/);
  assert.match(page, /SavedOpportunity\.list\('-created_date', 100, ownerId\)/);
  assert.match(page, /Project\.list\('-updated_date', 100, ownerId\)/);
  assert.match(page, /return \(\) => \{ controller.abort\(\); \}/);
});

test('grant model invocation, draft read and both save paths carry the initiating owner and cancellation', () => {
  assert.match(page, /getProjectGrantApplication\(opportunity.id, projectId, ownerId, signal\)/);
  assert.match(page, /expected_user_id: ownerId,\s*signal,/);
  assert.equal((page.match(/\}, ownerId, signal\);/g) || []).length, 2);
  assert.match(service, /getUsableSession\(\{ required: true, validate: true, expectedUserId, signal \}\)/);
  assert.equal((service.match(/await repository\(expectedUserId, signal\)/g) || []).length, 2);
  assert.match(service, /const result = await repo.save\(application\);\s*signal\?\.throwIfAborted\(\);/);
});
