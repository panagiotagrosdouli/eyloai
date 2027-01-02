import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/DreamTeam.jsx', import.meta.url), 'utf8');

test('team planner invalidates results on actual project or query change', () => {
  assert.match(source, /if \(active && !contextTouched.current\)/);
  assert.match(source, /const invalidateTeamContext = \(\) => \{[\s\S]*?buildRequest.current\?\.abort\(\);[\s\S]*?setTeam\(null\);/);
  assert.match(source, /if \(saveRef.current \|\| pid === selectedProjectId\) return;\s*invalidateTeamContext\(\);/);
  assert.match(source, /if \(saveRef.current\) return;\s*invalidateTeamContext\(\);\s*setQuery\(e.target.value\)/);
});

test('team planner searches a project by its topic, not by its full goal text', () => {
  assert.match(source, /projectSearchTerms\(project\)\) \|\| searchQuery;/);
});

test('team analysis scopes EYRA and retrieval to the initiating request and account', () => {
  assert.match(source, /buildRequest.current === controller && !signal.aborted/);
  assert.match(source, /searchOpenAlexAuthors\(topicQuery, 8, \{ signal, throwOnError: true \}\)/);
  assert.match(source, /searchOpenAlexInstitutions\(topicQuery, 5, \{ signal, throwOnError: true, publicationFallback: true \}\)/);
  assert.match(source, /InvokeLLM\(\{\s*expected_user_id: ownerId,\s*signal,/);
  assert.match(source, /await getUsableSession\(\{ required: true, validate: true, expectedUserId: ownerId, signal \}\);\s*if \(!isCurrent\(\)\) return;\s*setTeam/);
  assert.match(source, /finally \{\s*if \(buildRequest.current === controller\)/);
});

test('team planner locks context controls while saving a candidate', () => {
  assert.match(source, /onChange=\{handleProjectSelect\}\s*disabled=\{Boolean\(savingResearcherId\)\}/);
  assert.match(source, /value=\{query\}\s*disabled=\{Boolean\(savingResearcherId\)\}/);
  assert.match(source, /disabled=\{!query.trim\(\) \|\| loading \|\| Boolean\(savingResearcherId\)\}/);
});
