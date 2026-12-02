import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROJECT_TOOLS } from '../server/eyra-tool-registry.mjs';
import { routeEyraTools } from '../server/eyra-tool-routing.mjs';

const corpus = JSON.parse(readFileSync(new URL('./fixtures/eyra-intents-v1.json', import.meta.url), 'utf8'));

test('historical multilingual tool-routing corpus retains its 22 cases and language coverage', () => {
  assert.equal(corpus.version, 1);
  assert.equal(corpus.cases.length, 22);
  assert.deepEqual(new Set(corpus.cases.map(item => item.language)), new Set(['en', 'el', 'el-Latn', 'el-mixed']));
  assert.ok(corpus.cases.some(item => item.intents.length > 1));
});

for (const item of corpus.cases) {
  test(`historical tool-routing corpus ${item.id}`, () => {
    const result = routeEyraTools(item.prompt, PROJECT_TOOLS);
    assert.deepEqual(result.intents, item.intents, `unexpected route for ${item.id}`);
    if (item.strategy) assert.equal(result.strategy, item.strategy);
    else assert.equal(result.strategy, 'rules_then_model');
  });
}
