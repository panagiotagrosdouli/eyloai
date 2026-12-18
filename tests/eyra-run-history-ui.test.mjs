import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ui = readFileSync(new URL('../src/components/eyra/EyraCommandCenter.jsx', import.meta.url), 'utf8');
const viewer = readFileSync(new URL('../src/components/eyra/EyraAgentRunHistory.jsx', import.meta.url), 'utf8');
const client = readFileSync(new URL('../src/lib/eyra-run-history.js', import.meta.url), 'utf8');
const server = readFileSync(new URL('../api/eyra-runs.js', import.meta.url), 'utf8');

test('EYRA exposes operator run history, details, cancellation and deletion controls', () => {
  assert.match(viewer, /aria-label="EYRA agent runs"/);
  assert.match(viewer, /Agent run history/);
  assert.match(ui, /Agent runs/);
  assert.match(ui, /<EyraAgentRunHistory/);
  assert.match(ui, /loadEyraAgentRun\(id, owner, request.signal\)/);
  assert.match(ui, /cancelEyraAgentRun\(id, owner, request.signal\)/);
  assert.match(ui, /deleteEyraAgentRun\(id, owner, request.signal\)/);
  assert.match(ui, /window\.confirm\('Request cancellation/);
  assert.match(ui, /window\.confirm\('Permanently delete this completed agent run/);
  assert.match(viewer, /inspect the saved record before retrying/);
});

test('run UI does not silently claim in-flight action cancellation is atomic', () => {
  assert.match(viewer, /Cancellation is cooperative/);
  assert.match(server, /cancellation: 'best_effort'/);
  assert.match(server, /status: 'eq\.running'/);
  assert.match(server, /user_id: 'eq\.' \+ owner/);
});

test('run history uses verified auth, bounded result sets and rejects disabled feature', () => {
  assert.match(client, /protectedApiFetch\(url.pathname \+ url.search/);
  assert.match(client, /\}, owner\)/);
  assert.match(client, /readProtectedJson\(response\)/);
  assert.match(client, /Run history is not activated in this environment/);
  assert.match(client, /!hasUniqueLedgerIdentities\(result\.runs, 20\)/);
  assert.match(client, /!hasUniqueLedgerIdentities\(result\.actions, 8\)/);
  assert.doesNotMatch(client, /SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY/);
});

test('agent history binds requests and UI receipts to the initiating account and operation', () => {
  assert.match(ui, /agentRunRequestRef.current === request && !request.signal.aborted/);
  assert.match(ui, /agentRunRequestRef.current\?\.abort\(\); agentRunRequestRef.current = null/);
  assert.match(ui, /listEyraAgentRuns\(owner, request.signal\)/);
  assert.match(ui, /reviewStaleEyraAgentRun\(id, owner, request.signal\)/);
  assert.match(ui, /showAgentRuns && conversationOwner === user\?\.id/);
  assert.match(ui, /Refresh and inspect the run before retrying/);
  assert.match(client, /if \(!owner\) throw new SessionChangedError/);
});
