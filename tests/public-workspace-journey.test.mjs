import test from 'node:test';
import assert from 'node:assert/strict';
import { publicWorkspaceHref } from '../src/lib/public-workspace-journey.mjs';

test('public workspace journeys retain the exact approved destination after registration', () => {
  for (const path of ['/projects','/library','/learn','/home?eyra=open']) {
    assert.equal(publicWorkspaceHref(path), '/register?from=' + encodeURIComponent(path));
    assert.equal(publicWorkspaceHref(path, true), path);
    assert.equal(publicWorkspaceHref(path, false), '/register?from=' + encodeURIComponent(path));
  }
});
test('public journey links reject arbitrary URLs and sensitive query parameters', () => {
  for (const path of ['https://evil.example/', '//evil.example/', '/projects?email=fixture@example.invalid', '/projects/../settings', '/settings', null, undefined]) {
    assert.throws(() => publicWorkspaceHref(path), /Unknown public workspace destination/);
  }
});
test('only explicit authenticated state bypasses the registration handoff', () => {
  for (const value of ['authenticated', 1, null, {}, undefined]) {
    assert.equal(publicWorkspaceHref('/learn', value), '/register?from=%2Flearn');
  }
});
