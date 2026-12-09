import test from 'node:test';
import assert from 'node:assert/strict';
import { clearResearcherSessionState } from '../src/lib/researcher-session-reset.mjs';

test('researcher account changes clear CV, profile, search, evidence, and draft state', () => {
  const nextState = {};
  const fields = [
    'query', 'profile', 'cvText', 'cvName', 'cvError', 'profileMatching', 'results', 'loading',
    'hasSearched', 'searchError', 'searchPlan', 'lastRefreshed', 'page', 'hasMore',
    'outreachResearcher', 'outreachDraft', 'copyStatus', 'evidence',
  ];
  const setters = Object.fromEntries(fields.map(field => [`set${field[0].toUpperCase()}${field.slice(1)}`, value => {
    nextState[field] = value;
  }]));

  clearResearcherSessionState(setters);

  assert.deepEqual(nextState, {
    query: '', profile: null, cvText: '', cvName: '', cvError: '', profileMatching: false,
    results: [], loading: false, hasSearched: false, searchError: '', searchPlan: null,
    lastRefreshed: null, page: 1, hasMore: false, outreachResearcher: null,
    outreachDraft: '', copyStatus: '', evidence: {},
  });
});

test('researcher pages bind async profile, CV, and publication results to the current session generation', async () => {
  const source = await import('node:fs/promises').then(fs => fs.readFile(new URL('../src/pages/Researchers.jsx', import.meta.url), 'utf8'));
  assert.match(source, /previousOwnerId = useRef\(ownerId\)/);
  assert.match(source, /sessionGeneration\.current \+= 1/);
  assert.match(source, /if \(generation !== sessionGeneration\.current\) return;/);
  assert.match(source, /requestedOwnerId !== user\?\.id \|\| me\?\.id !== requestedOwnerId/);
  assert.match(source, /next\.delete\('q'\)/);
});
