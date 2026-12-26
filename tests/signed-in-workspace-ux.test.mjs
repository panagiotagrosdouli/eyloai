import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('signed-in Home keeps evidence-first actions prominent and uses responsive layout', () => {
  const home = read('components/dashboard/EyraHome.jsx');
  assert.match(home, /Your research journey/);
  assert.match(home, /Where should your research go next\?/);
  assert.match(home, /EvidenceJourneyNav/);
  assert.match(home, /New to EYLO\? Start here\./);
  assert.ok(home.indexOf('id="continue-heading"') < home.indexOf('id="start-here-title"'), 'Returning users reach their work before onboarding');
  assert.match(home, /onSearch\(homeQuery\.trim\(\)\)/);
  assert.match(home, /eylo:open-eyra/);
  assert.match(home, /disabled=\{!eyraReady\}/);
  assert.match(home, /visibleOwnerProfileState\(profileState, ownerId\)/);
  for (const target of ['/search', '/library', '/projects?new=1', '/study-planner', '/opportunities']) {
    assert.ok(home.includes(target), 'missing functional path: ' + target);
  }
});

test('workspace shell retains usable desktop and mobile navigation', () => {
  const layout = read('components/layout/AppLayout.jsx');
  assert.match(layout, /aria-label="Workspace navigation"/);
  assert.match(layout, /aria-label="Primary mobile navigation"/);
  assert.match(layout, /id="main-content"/);
  assert.match(layout, /<WorkspaceBreadcrumbs \/>/);
  assert.match(layout, /<EyraCommandCenter open=\{eyraOpen\}/);
  assert.match(layout, /focus-visible:outline/);
  assert.match(layout, /bg-card\/95 shadow-sm backdrop-blur-xl/);
});

test('signed-in tool directory has goal search, categories and distinct empty state', () => {
  const tools = read('pages/ProductTools.jsx');
  assert.match(tools, /Tool directory/);
  assert.match(tools, /aria-label="Browse EYLO tools"/);
  assert.match(tools, /type="search"/);
  assert.match(tools, /aria-pressed=\{category === name\}/);
  assert.match(tools, /No tools found/);
  assert.match(tools, /Show all tools/);
  assert.match(tools, /focus-visible:outline/);
  assert.match(tools, /rankDirectoryTools\(DIRECTORY, query\)/);
  assert.match(tools, /Recently opened/);
  assert.match(tools, /Favorites/);
  assert.match(tools, /Based on your recent or favorite tools/);
  assert.match(tools, /aria-pressed=\{favorite\}/);
});


test('signed-in Home exposes the main workspace areas with accessible canonical links', () => {
  const home = read('components/dashboard/EyraHome.jsx');
  assert.match(home, /aria-labelledby="workspace-hub-heading"/);
  assert.match(home, /aria-label="Workspace areas"/);
  for (const target of ['/workspace/literature-search', '/learn', '/documents/new', '/tools', '/labs/data', '/projects', '/researchers']) {
    assert.ok(home.includes(`href: '${target}'`) || home.includes(`to="${target}"`), 'missing workspace area: ' + target);
  }
  assert.match(home, /focus-visible:outline/);
});

test('signed-in dashboard keeps interest suggestions owner-scoped and non-blocking', () => {
  const dashboard = read('components/dashboard/PersonalizedDashboard.jsx');
  assert.match(dashboard, /suggestInterestTools/);
  assert.match(dashboard, /profile\?\.id === ownerId/);
  assert.match(dashboard, /catch\(\(\) => \{\}\)/);
  assert.match(dashboard, /dashboard-interest-tools-heading/);
  assert.match(dashboard, /to=\{toolHref\(item\)\}/);
});

test('dashboard product cards resolve routes from the shared directory', () => {
  const dashboard = read('components/dashboard/PersonalizedDashboard.jsx');
  assert.match(dashboard, /import \{ DIRECTORY, toolHref \} from '@\/lib\/product-directory\.mjs'/);
  assert.match(dashboard, /DASHBOARD_PRODUCT_CARDS/);
  assert.match(dashboard, /DIRECTORY\.find\(entry => entry\.slug === card\.slug\)/);
  assert.match(dashboard, /return item \? \{ \.\.\.card, href: toolHref\(item\) \} : null/);
  assert.match(dashboard, /focus-visible:outline/);
});
