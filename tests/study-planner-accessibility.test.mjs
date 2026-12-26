import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Study Planner preserves owner-bound state and keyboard-accessible actions', () => {
  const page = read('pages/StudyPlanner.jsx');

  assert.match(page, /filter\(\{ area: 'study' \}, '-updated_date', 1000, ownerId\)/);\n  assert.match(page, /updateIfUnchanged\(selected\.id, savePayload, selected\.updated_date, ownerId\)/);\n  assert.match(page, /delete\(item\.id, ownerId\)/);
  assert.match(page, /aria-label=\{`\$\{item\.status === 'done' \? 'Reopen' : 'Complete'\} \$\{item\.title\}`\}/);
  assert.match(page, /aria-label="Study plan item editor"/);
  assert.match(page, /id="study-filter"/);
  assert.match(page, /id="study-course-filter"/);
  assert.ok((page.match(/focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/g) || []).length >= 8);
});
