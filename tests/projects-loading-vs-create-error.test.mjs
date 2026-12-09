import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/Projects.jsx', import.meta.url), 'utf8');

test('project load errors are tracked separately from project creation errors', () => {
  assert.match(source, /const \[loadError, setLoadError\] = useState\(''\)/);
  assert.match(source, /catch \(failure\) \{[\s\S]*?setLoadError\(/);
  assert.match(source, /catch \(createError\) \{\s*setError\(/);
});

test('project lists clear and discard stale loads when the authenticated owner changes', () => {
  assert.match(source, /setProjects\(\[\]\);\s*setHasMoreProjects\(false\);/);
  assert.match(source, /const page = await base44\.entities\.Project\.listPage\([^;]+, ownerId\);\s*if \(generation !== loadGenerationRef\.current \|\| ownerId !== user\?\.id\) return;/);
  assert.match(source, /catch \(failure\) \{\s*if \(generation !== loadGenerationRef\.current \|\| ownerId !== user\?\.id\) return;/);
  assert.match(source, /useWorkspaceSyncRefresh\(user\?\.id, \['projects'\]/);
});

test('project empty state does not misrepresent a failed creation as a failed list', () => {
  assert.match(source, /loadError && projects\.length === 0/);
  assert.doesNotMatch(source, /\) : error && projects\.length === 0/);
  assert.match(source, /loadError && <button type="button" onClick=\{projects\.length > 0 \? loadOlderProjects : loadProjects\}/);
});

test('out-of-order project refresh and pagination responses cannot overwrite the latest owner view', () => {
  assert.match(source, /const loadGenerationRef = useRef\(0\)/);
  assert.match(source, /return \(\) => \{ loadGenerationRef\.current \+= 1; \}/,
    'owner changes and unmounts invalidate in-flight project reads');
  assert.match(source, /const generation = \+\+loadGenerationRef\.current;[\s\S]*?const page = await base44\.entities\.Project\.listPage[\s\S]*?if \(generation !== loadGenerationRef\.current \|\| ownerId !== user\?\.id\) return;\s*setProjects\(page\.items\)/,
    'only the newest project-list response can replace the visible records');
  assert.match(source, /const generation = loadGenerationRef\.current;[\s\S]*?const page = await base44\.entities\.Project\.listPage\([^;]+projects\.length, ownerId\);\s*if \(generation !== loadGenerationRef\.current \|\| ownerId !== user\?\.id\) return;/,
    'pagination results are discarded after a newer refresh begins');
});

test('project deletion pins the initiating owner and ignores stale account results', () => {
  assert.match(source, /const ownerId = user\?\.id;\s*const generation = loadGenerationRef\.current;[\s\S]*?await base44\.entities\.Project\.delete\(id, ownerId\);\s*if \(generation !== loadGenerationRef\.current \|\| ownerId !== user\?\.id\) return;/);
});
