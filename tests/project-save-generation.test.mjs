import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/ProjectDetail.jsx', import.meta.url), 'utf8');
test('project save and conflict callbacks discard late results from an earlier route generation', () => {
  for (const [start, end] of [['showProjectConflict','refreshConflict'],['refreshConflict','saveProject'],['saveProject','toggleTask'],['toggleTask','addWorkplanTask']]) {
    const block = source.slice(source.indexOf('const '+start+' ='), source.indexOf('const '+end+' ='));
    assert.match(block, /const generation = loadGenerationRef.current/);
    assert.match(block, /await [\s\S]*?if \(loadGenerationRef.current !== generation\) return;/);
    assert.match(block, /catch \([^)]*\) \{\s*if \(loadGenerationRef.current !== generation\) return;/);
    assert.match(block, /finally \{\s*if \(loadGenerationRef.current === generation\)/);
  }
});
