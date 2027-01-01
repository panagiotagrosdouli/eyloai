import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('selected EYLO and EYRA brand assets are used with responsive sizing and accessible labels', () => {
  const brand = source('components/brand/BrandLogo.jsx');
  assert.match(brand, /brand\/eylo-light\.svg/);
  assert.match(brand, /import\.meta\.env\.BASE_URL\}brand\/eyra-identity-light\.webp/);
  assert.match(brand, /import\.meta\.env\.BASE_URL\}brand\/eyra-runtime-orb\.webp/);
  assert.match(brand, /import\.meta\.env\.BASE_URL/);
  assert.match(brand, /alt=\{decorative \? '' : label\}/);
  assert.match(brand, /loading=\{priority \? 'eager' : 'lazy'\}/);
  assert.match(brand, /export function EyraOrb/);
  assert.doesNotMatch(brand, /function ResearchMark\(/);
});

test('public and first-use surfaces explain EYLO and EYRA as one connected system', () => {
  const identity = source('components/marketing/ProductIdentityRail.jsx');
  const landing = source('pages/Landing.jsx');
  const auth = source('components/AuthLayout.jsx');
  assert.match(identity, /Research workspace/);
  assert.match(identity, /Research copilot/);
  assert.match(identity, /publicWorkspaceHref\("\/home\?eyra=open"/);
  assert.match(landing, /Think further with EYRA\./);
  assert.match(auth, /<ProductIdentityRail compact \/>/);
});

test('All tools is a plain link to the searchable directory, without pop-up menus', () => {
  const layout = source('components/layout/AppLayout.jsx');
  const directory = source('pages/ProductTools.jsx');
  assert.match(layout, /label: 'All tools', path: '\/tools'/);
  assert.doesNotMatch(layout, /toolsOpen|quick finder/);
  assert.match(directory, /id="tool-directory-search" type="search"/);
  assert.match(layout, /<EyraCommandCenter open=\{eyraOpen\}/);
});

test('home prioritizes research search and presents owner-isolated work in a responsive grid', () => {
  const home = source('components/dashboard/EyraHome.jsx');
  assert.match(home, /home-grid/);
  assert.match(home, /home-continue/);
  // De-duplication is exercised behaviourally in home-workspace-summary.test.mjs.
  assert.match(home, /buildContinueItems\(\{ projects, papers, searches \}\)/);
  assert.match(home, /visibleOwnerProfileState\(profileState, ownerId\)/);
  assert.match(home, /onSearch\(homeQuery\.trim\(\)\)/);
  assert.match(home, /eylo:open-eyra/);
  for (const route of ['/library', '/projects?new=1', '/literature-review']) {
    assert.ok(home.includes(route), 'missing original functional route ' + route);
  }
});


test('command-center EYRA handoff preserves the active search question', () => {
  const command = source('components/layout/GlobalCommandCenter.jsx');
  const eyra = source('components/eyra/EyraCommandCenter.jsx');
  assert.ok(command.includes("new CustomEvent('eylo:open-eyra', { detail: { draft: query.trim() } })"));
  assert.ok(eyra.includes('setInput(draft.trim())'));
});

test('legacy EYLO research entry submits its question into the shared EYRA entry point', () => {
  const entry = source('components/eylo/ResearchQuestion.jsx');
  assert.match(entry, /<form onSubmit=/);
  assert.match(entry, /type="submit" disabled=\{!question\.trim\(\)\}/);
  assert.match(entry, /new CustomEvent\('eylo:open-eyra', \{ detail: \{ draft \} \}\)/);
  assert.match(entry, /onSubmit\(draft\)/);
});

test('EYRA composer and secondary history tools remain functional and accessible', () => {
  const ui = source('components/eyra/EyraCommandCenter.jsx');
  const composer = source('components/eyra/EyraComposer.jsx');
  assert.match(ui, /aria-modal="true"/);
  assert.match(ui, /aria-labelledby="eyra-dialog-title"/);
  assert.match(ui, /History &amp; tools/);
  assert.match(ui, /onClick=\{exportConversation\}/);
  assert.match(ui, /<EyraAgentRunHistory/);
  assert.match(ui, /<EyraWriteIntentReview/);
  assert.match(ui, /onChange=\{event => \{ setAllowWorkspaceActions\(event\.target\.checked\)/);
  assert.match(composer, /htmlFor="eyra-message-input"[^>]*>Message EYRA/);
  assert.match(composer, /aria-label="Send message"/);
  assert.match(composer, /onStartListening/);
  assert.match(composer, /disabled=\{!value\.trim\(\) \|\| loading\}/);
});
