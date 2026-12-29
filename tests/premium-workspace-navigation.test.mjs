import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const layout = readFileSync(new URL('../src/components/layout/AppLayout.jsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');

test('core navigation exposes the canonical private Library without removing Learning', () => {
  const block = layout.match(/const PRIMARY_NAV = \[([\s\S]*?)\];/)?.[1] || '';
  const routes = [...block.matchAll(/path: '([^']+)'/g)].map(match => match[1]);
  assert.deepEqual(routes, ['/home', '/search', '/projects', '/library', '/learn']);
  assert.match(app, /path="\/library"/);
  assert.match(app, /path="\/learn"/);
  assert.match(layout, /const MOBILE_PRIMARY_NAV = PRIMARY_NAV\.filter\(item => item\.path !== '\/learn'\)/);
  assert.equal(routes.filter(path => path !== '/learn').length + 1, 5);
  assert.match(layout, /MOBILE_PRIMARY_NAV\.slice\(0, 2\)/);
  assert.match(layout, /MOBILE_PRIMARY_NAV\.slice\(2\)/);
  assert.match(layout, /grid-cols-5 items-end/);
});

test('Library has its own selected state rather than a second active My workspace item', () => {
  const active = layout.match(/const primaryActive = ([^\n]+)/)?.[1] || '';
  assert.match(active, /isActive\(item\.path\)/);
  assert.doesNotMatch(active, /'\/library'/);
});

test('compact desktop navigation retains text for assistive technology and focus styling', () => {
  assert.match(layout, /title=\{t\(item\.label\)\}/);
  assert.match(layout, /sr-only xl:not-sr-only/);
  assert.match(layout, /premium-sidebar-link/);
  assert.match(layout, /premium-sidebar-label/);
  assert.match(layout, /aria-label=\{sidebarCollapsed \? 'Expand workspace sidebar' : 'Collapse workspace sidebar'\}/);
});

test('command search has a visible trigger at every desktop and mobile breakpoint', () => {
  const triggers = [...layout.matchAll(/data-eylo-command-trigger[\s\S]*?className="([^"]+)"/g)].map(match => match[1]);
  assert.equal(triggers.length, 2);
  assert.match(triggers[0], /lg:inline-flex/);
  assert.doesNotMatch(triggers[0], /xl:inline-flex/);
  assert.match(triggers[1], /lg:hidden/);
  assert.ok(triggers.every(trigger => /min-h-11 min-w-11/.test(trigger)));
});

test('compact desktop actions preserve accessible names and expand text at xl', () => {
  assert.match(layout, /aria-label=\{aiAvailable \? 'Ask EYRA' : 'EYRA unavailable'\}/);
  assert.match(layout, /<span className="sr-only xl:not-sr-only">Ask EYRA<\/span>/);
  assert.match(layout, /aria-label="Sign out of EYLO"/);
  assert.match(layout, /<span className="sr-only xl:not-sr-only">\{signingOut \? 'Signing out…' : 'Sign out'\}<\/span>/);
});


test('desktop rail is a real collapsible workspace sidebar and preserves mobile navigation', () => {
  const css = readFileSync(new URL('../src/components/layout/premium-workspace.css', import.meta.url), 'utf8');
  assert.match(layout, /id="desktop-workspace-sidebar"/);
  assert.match(layout, /data-sidebar-collapsed=\{sidebarCollapsed/);
  assert.match(css, /position:fixed; z-index:55; inset:0 auto 0 0/);
  assert.match(css, /margin-left:var\(--premium-sidebar-width\)/);
  assert.match(css, /data-sidebar-collapsed="true"/);
  assert.match(css, /@container \(min-width:850px\)/);
});

test('desktop sidebar markup activates the fixed and collapsible stylesheet contract', () => {
  const sidebar = layout.match(/<nav id="desktop-workspace-sidebar" className="([^"]+)"/)?.[1];
  assert.ok(sidebar, 'desktop navigation is present');
  assert.ok(sidebar.split(/\s+/).includes('premium-sidebar'), 'markup must match the stylesheet root class');
  const css = readFileSync(new URL('../src/components/layout/premium-workspace.css', import.meta.url), 'utf8');
  assert.match(css, /\.eylo-premium-shell \.premium-sidebar\s*\{\s*position:fixed;/);
});
