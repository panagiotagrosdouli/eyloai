import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/pages/IdeaVault.jsx', import.meta.url), 'utf8');

test('Idea Vault bounds loading and exposes a retry after provider failure', () => {
  assert.match(source, /IDEAS_LOAD_TIMEOUT_MS\s*=\s*12_000/);
  assert.match(source, /promiseWithTimeout\([\s\S]*?Idea\.list\('-created_date', 1000, ownerId\)[\s\S]*?IDEAS_LOAD_TIMEOUT_MS/);
  assert.match(source, /\.catch\(error => \{[\s\S]*?setLoadError\(/);
  assert.match(source, /\.finally\(\(\) => \{ if \(active\) setLoading\(false\); \}\)/);
  assert.match(source, /loadError \?\s*\([\s\S]*?onClick=\{loadIdeas\}/);
});

test('Idea Vault persists edits and confirms destructive deletes', () => {
  assert.match(source, /startEditing = \(idea\)/);
  assert.match(source, /base44\.entities\.Idea\.update\(editingId, payload, ownerId\)/);
  assert.match(source, /aria-label=\{`Edit \$\{idea\.title/);
  assert.match(source, /window\.confirm\(`Delete/);
  assert.match(source, /base44\.entities\.Idea\.delete\(id, ownerId\)/);
  assert.match(source, /title: 'Idea could not be deleted'/);
});

test('Idea Vault does not report failed saves as successful', () => {
  assert.match(source, /base44\.entities\.Idea\.create\(\{ \.\.\.payload, status: 'active' \}, ownerId\)/);
  assert.match(source, /title: editingId \? 'Idea could not be updated' : 'Idea could not be saved'/);
  assert.match(source, /disabled=\{!form\.title\.trim\(\) \|\| saving\}/);
});
