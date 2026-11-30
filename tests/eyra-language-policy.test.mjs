import test from 'node:test';
import assert from 'node:assert/strict';
import { eyraResponseLanguageInstruction } from '../server/eyra-language-policy.mjs';

test('Greek requests receive a modern Greek reply instruction with terminology preserved', () => {
  const instruction = eyraResponseLanguageInstruction('Εξήγησε μου το confidence interval της μελέτης.');
  assert.match(instruction, /modern Greek using Greek script/);
  assert.match(instruction, /scientific terminology/);
});

test('Greeklish and mixed Greeklish-English requests receive a Greek script reply instruction', () => {
  for (const prompt of [
    'Eksigise mou ti einai to p-value',
    'Can you grapse synoptika ta methods?',
    'kalimera',
  ]) {
    assert.match(eyraResponseLanguageInstruction(prompt), /modern Greek using Greek script/, prompt);
  }
});

test('English requests stay in English and incidental foreign words do not force Greek', () => {
  assert.match(eyraResponseLanguageInstruction('Explain the evidence and limitations of this randomized study.'), /Respond in English/);
  assert.match(eyraResponseLanguageInstruction('Please explain the Greek word kalimera in this paper.'), /Respond in English/);
});

test('unknown, empty, and non-text inputs defer to the shared provider language instruction', () => {
  assert.equal(eyraResponseLanguageInstruction('こんにちは、これを説明してください'), '');
  assert.equal(eyraResponseLanguageInstruction(''), '');
  assert.equal(eyraResponseLanguageInstruction(null), '');
});
