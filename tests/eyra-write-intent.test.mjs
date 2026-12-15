import test from 'node:test';
import assert from 'node:assert/strict';
import { requestedEyraWrites } from '../src/lib/eyra-write-intent.mjs';

test('EYRA classifies only explicit positive record writes', () => {
  assert.deepEqual(requestedEyraWrites('Create a project about research.'), { project: true, paper: false });
  assert.deepEqual(requestedEyraWrites('Save this paper to my Library.'), { project: false, paper: true });
  assert.deepEqual(requestedEyraWrites('What makes a good project?'), { project: false, paper: false });
  assert.deepEqual(requestedEyraWrites('Review the metadata for DOI 10.1000/test.'), { project: false, paper: false });
  assert.deepEqual(requestedEyraWrites('Create a project and save this paper.'), { project: true, paper: true });
});

test('EYRA supports positive Greek writes and refuses negations', () => {
  assert.equal(requestedEyraWrites('Δημιούργησε ένα νέο έργο για την έρευνά μου.').project, true);
  assert.equal(requestedEyraWrites('Φτιάξε ένα έργο για το διδακτορικό.').project, true);
  assert.equal(requestedEyraWrites('Αποθήκευσε αυτό το άρθρο.').paper, true);
  assert.deepEqual(requestedEyraWrites('Μην αποθήκευσε το άρθρο.'), { project: false, paper: false });
  assert.deepEqual(requestedEyraWrites('Do not create a project.'), { project: false, paper: false });
});

test('invalid or overly large requests never imply write authorization', () => {
  assert.deepEqual(requestedEyraWrites({ text: 'Create a project' }), { project: false, paper: false });
  assert.deepEqual(requestedEyraWrites('Create a project ' + 'x'.repeat(2000)), { project: false, paper: false });
  assert.deepEqual(requestedEyraWrites(''), { project: false, paper: false });
});

test('library reads, quoted commands and hypothetical writes cannot imply consent', () => {
  for (const prompt of ['Show my library', 'Τι υπάρχει στη βιβλιοθήκη μου;', 'Explain how to create a project', 'Should I create a project?', 'If I create a project, what happens?', 'Imagine a new project', 'Explain "Save this paper"', 'Create a project without saving this paper', 'Μην δημιουργήσεις έργο', 'Min create a project', '¿Cómo crear un proyecto?', 'プロジェクトを作成する方法']) {
    assert.deepEqual(requestedEyraWrites(prompt), { project: false, paper: false }, prompt);
  }
  assert.deepEqual(requestedEyraWrites('Please create a project and save this paper.'), { project: true, paper: true });
});

test('Greeklish direct writes preserve the explicit-intent and negation boundaries', () => {
  assert.deepEqual(requestedEyraWrites('Dimiourgise neo ergo gia tin erevna mou.'), { project: true, paper: false });
  assert.deepEqual(requestedEyraWrites('Parakalo apothikeuse auto to arthro.'), { project: false, paper: true });
  assert.deepEqual(requestedEyraWrites('Ftiaxe ena ergo kai apothikefse to arthro.'), { project: true, paper: true });
  for (const prompt of ['Min apothikeuse to arthro.', 'An dimiourgise neo ergo', 'Ti tha eprepe na apothikeuso?', 'Eksigise pos na ftiaxe ena ergo', 'Ftiaxe ena ergo xoris apothikefse to arthro', '"Ftiaxe ena ergo"']) {
    assert.deepEqual(requestedEyraWrites(prompt), { project: false, paper: false }, prompt);
  }
});
