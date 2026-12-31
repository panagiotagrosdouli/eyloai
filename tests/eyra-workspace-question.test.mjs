import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isWorkspaceQuestion } from '../src/lib/eyra-workspace-question.mjs';
import { evidenceSnapshot } from '../src/lib/evidence-snapshot.mjs';

test('questions about the person’s own records are recognised in English, Greek and Greeklish', () => {
  for (const text of ['Show my projects', 'Which tasks do I have this week?', 'Ποια projects έχω;', 'Δείξε μου τις σημειώσεις μου', 'Τι ραντεβού έχω αύριο;', 'poia projects exo', 'What did I save in my library?']) {
    assert.equal(isWorkspaceQuestion(text), true, text);
  }
});

test('research questions and write requests keep their own path', () => {
  for (const text of ['Does sleep improve memory?', 'Projects on healthy ageing', 'Explain how to plan my next task', 'Πώς να οργανώσω τις εργασίες μου;', 'Find evidence for my project', 'Βρες μελέτες για το project μου', 'Create a new project for my thesis', 'Ποια είναι η επίδραση του ύπνου;', '', null, 'my projects '.repeat(200)]) {
    assert.equal(isWorkspaceQuestion(text), false, String(text).slice(0, 60));
  }
});

test('workspace questions read records without gaining write permission', () => {
  const source = readFileSync(new URL('../src/components/eyra/EyraCommandCenter.jsx', import.meta.url), 'utf8');
  assert.match(source, /const readsWorkspace = !allowWorkspaceActions && preferences\.data_personalization && isWorkspaceQuestion\(content\);/);
  assert.match(source, /write_confirmed: allowWorkspaceActions && writeConfirmed,/);
});

test('a significance statement is not quoted as the finding', () => {
  const { finding } = evidenceSnapshot({ title: 'A', summary: 'Mice slept. SIGNIFICANCE STATEMENT Dementia is a common and serious condition worldwide. We found that sleep improved recall.' });
  assert.equal(finding.quote, 'We found that sleep improved recall.');
});
