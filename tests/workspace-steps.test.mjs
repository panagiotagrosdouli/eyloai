import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RESEARCH_STEPS, filterToolGroups } from '../src/lib/tool-directory-search.mjs';
import { contextualToolPath } from '../src/lib/product-destinations.mjs';
import { DIRECTORY, toolHref } from '../src/lib/product-directory.mjs';
import { RESEARCH_STEPS as journeySteps } from '../src/lib/research-steps.mjs';

test('public and workspace journeys use the same five distinct destinations as the tool finder', () => {
  assert.equal(journeySteps, RESEARCH_STEPS);
  const paths = journeySteps.map(([, , path]) => path);
  assert.equal(new Set(paths).size, 5);
  assert.deepEqual(paths, ['/search', '/library', '/projects', '/tools/decisions', '/calendar']);
  const nav = readFileSync(new URL('../src/components/journey/EvidenceJourneyNav.jsx', import.meta.url), 'utf8');
  assert.match(nav, /RESEARCH_STEPS\.map\(\(\[label, detail, path\]/);
  assert.match(nav, /<Link\s+to=\{path\}/);
  assert.match(nav, /aria-current=\{active \? 'step' : undefined\}/);
  assert.match(nav, /focus-visible:outline-offset-2/);
  const discovery = readFileSync(new URL('../src/pages/PublicDiscovery.jsx', import.meta.url), 'utf8');
  assert.ok(discovery.includes('<EvidenceJourneyNav current="' + journeySteps[0][0] + '"'));
});

test('each research step leads to a registered tool and can be found by intent', () => {
  assert.deepEqual(RESEARCH_STEPS.map(([step]) => step), ['Discover', 'Understand', 'Organize', 'Decide', 'Plan']);
  const items = DIRECTORY.map(tool => ({ path: toolHref(tool) }));
  for (const [step, action, path] of RESEARCH_STEPS) {
    for (const query of [step, action]) {
      const results = filterToolGroups([{ section: 'Tools', items }], query);
      assert.ok(results.some(group => group.items.some(item => item.path === path)), query);
    }
  }
});

test('project decisions retain the active project and unscoped visits use the chooser', () => {
  const id = '123e4567-e89b-42d3-a456-426614174000';
  const path = RESEARCH_STEPS.find(([step]) => step === 'Decide')[2];
  assert.equal(contextualToolPath(path, '/projects/' + id + '/thesis'), '/projects/' + id + '/decisions');
  assert.equal(contextualToolPath(path, '/home'), '/tools/decisions');
});

test('both tool finders announce results and offer keyboard-accessible steps after empty searches', () => {
  const layout = readFileSync(new URL('../src/components/layout/AppLayout.jsx', import.meta.url), 'utf8');
  assert.equal(layout.match(/<FinderGuide groups=/g).length, 2);
  assert.match(layout, /role="status" aria-atomic="true"/);
  assert.match(layout, /!query.trim\(\) \|\| !count/);
  assert.match(layout, /<summary[^>]*>Research steps/);
});
