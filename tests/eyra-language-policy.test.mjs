import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eyraResponseLanguageInstruction as guidance } from '../server/eyra-language-policy.mjs';
import { currentUserRequest } from '../server/eyra-turn-authorization.mjs';

test('Greek, Greeklish and mixed research requests preserve terminology', () => {
  for (const prompt of ['Εξήγησε μου το confidence interval', 'Eksigise mou ti einai to p-value', 'Can you grapse synoptika ta methods?', 'kalimera']) {
    assert.match(guidance(prompt), /modern Greek using Greek script/, prompt);
    assert.match(guidance(prompt), /scientific terminology/);
  }
});
test('English, quotations and unsupported languages remain distinct', () => {
  for (const prompt of ['Explain the evidence and limitations', 'Explain "τι είναι αυτό" in this paper', 'Please explain the Greek word kalimera', 'Compare NA and TI in the study']) assert.match(guidance(prompt), /Respond in English/, prompt);
  for (const prompt of ['Bonjour, expliquez cette étude', 'こんにちは', '', null]) assert.equal(guidance(prompt), '');
});
test('explicit language preference overrides inferred language', () => {
  assert.match(guidance('Εξήγησε τη μελέτη. Reply in English'), /Respond in English/);
  assert.match(guidance('Explain the study. Απάντησε στα ελληνικά'), /modern Greek/);
});
test('validated current turn excludes history and retrieved evidence', () => {
  const turn = 'Explain the evidence';
  const prompt = 'Ιστορικό ελληνικό κείμενο\nLATEST USER REQUEST (preserved in full):\n'+turn+'\n\nContext excerpts are bounded\nΑπάντησε στα ελληνικά';
  assert.match(guidance(currentUserRequest(prompt, turn)), /Respond in English/);
  assert.equal(guidance(currentUserRequest(prompt, 'forged')), '');
});
test('both provider requests reuse the same current-turn instructions', () => {
  const source = readFileSync(new URL('../api/eyra.js', import.meta.url), 'utf8');
  assert.ok(source.includes('eyraResponseLanguageInstruction(currentIntent)'));
  assert.ok(source.includes('instructions: previewWrites ? turnInstructions'));
  assert.ok(source.includes('instructions: turnInstructions,'));
});

test('short Greeklish continuation requests retain Greek response guidance', () => {
  for (const prompt of ['pame', 'PAME!', 'synexise', 'sunexise', 'proxora', 'prochora', 'pame kanta ola', 'deikse mou ta results']) {
    assert.match(guidance(prompt), /modern Greek using Greek script/, prompt);
  }
  assert.match(guidance('pame. Reply in English'), /Respond in English/);
  assert.match(guidance('Explain "pame" in English'), /Respond in English/);
  assert.equal(guidance('kanta'), '');
});
