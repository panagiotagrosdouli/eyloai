import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Life exposes keyboard-visible focus for its primary controls', () => {
  const life = read('pages/Life.jsx');
  const focusRing = /focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/;
  assert.match(life, focusRing);
  assert.match(life, /Goals & milestones/);
  assert.match(life, /Reload saved tasks/);
  assert.match(life, /New task/);
  assert.match(life, /id="life-task-filter"/);
  assert.match(life, /aria-label=\{task\.status === 'done' \? `Reopen/);
  assert.match(life, /aria-label="Task editor"/);
  assert.match(life, /Your draft is still here/);
});
