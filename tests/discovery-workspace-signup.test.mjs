import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

import { getSafeRedirect } from '../src/lib/auth/safeRedirect.ts';
import {
  buildResearchWorkspaceSignupHref,
  buildResearchWorkspacePath,
  getResearchIdeaForNewProject,
} from '../src/lib/discovery/workspaceSignup.js';

test('saving public research preserves its idea through email confirmation and opens a new project', () => {
  const signup = new URL(buildResearchWorkspaceSignupHref('climate change adaptation'), 'https://eylo.local');
  const destination = getSafeRedirect(signup.searchParams.get('from'));
  const project = new URL(destination, 'https://eylo.local');

  assert.equal(signup.pathname, '/register');
  assert.equal(project.pathname, '/projects');
  assert.equal(project.searchParams.get('new'), '1');
  assert.equal(getResearchIdeaForNewProject(project.searchParams), 'climate change adaptation');
});

test('workspace signup links safely bound long ideas and support empty searches', () => {
  const longIdea = 'x'.repeat(900);
  const signup = new URL(buildResearchWorkspaceSignupHref(longIdea), 'https://eylo.local');
  const project = new URL(getSafeRedirect(signup.searchParams.get('from')), 'https://eylo.local');

  assert.equal(getResearchIdeaForNewProject(project.searchParams).length, 500);
  const blankSignup = new URL(buildResearchWorkspaceSignupHref(''), 'https://eylo.local');
  const blankProject = new URL(getSafeRedirect(blankSignup.searchParams.get('from')), 'https://eylo.local');
  assert.equal(blankProject.pathname, '/projects');
  assert.equal(blankProject.searchParams.get('new'), '1');
});

test('signed-in researcher creates a project directly rather than returning to registration', () => {
  const destination = new URL(buildResearchWorkspacePath('  climate change adaptation  '), 'https://eylo.local');
  assert.equal(destination.pathname, '/projects');
  assert.equal(destination.searchParams.get('new'), '1');
  assert.equal(destination.searchParams.get('idea'), 'climate change adaptation');
  assert.equal(new URL(buildResearchWorkspacePath('x'.repeat(900)), 'https://eylo.local').searchParams.get('idea').length, 500);
  const publicHome = readFileSync(new URL('../src/pages/PublicDiscovery.jsx', import.meta.url), 'utf8');
  assert.match(publicHome, /authStatus === 'authenticated' \? buildResearchWorkspacePath\(initialQuery\) : buildResearchWorkspaceSignupHref\(initialQuery\)/);
  assert.match(publicHome, /authStatus === 'authenticated' \? 'Create research project' : 'Save research'/);
});

test('Discover uses one account-aware project handoff for header, mobile and results actions', () => {
  const source = readFileSync(new URL('../src/pages/PublicDiscovery.jsx', import.meta.url), 'utf8');
  assert.match(source, /const workspaceHref = authStatus === 'authenticated' \? buildResearchWorkspacePath\(initialQuery\) : buildResearchWorkspaceSignupHref\(initialQuery\)/);
  assert.equal((source.match(/to=\{workspaceHref\}/g) || []).length, 3);
  assert.match(source, /sm:hidden"><Link to=\{workspaceHref\}/);
  assert.match(source, /authStatus === 'authenticated' \? '\/home' : '\/'/);
  assert.match(source, /authStatus === 'authenticated' \? 'Back to workspace' : 'Back to EYLO'/);
});
