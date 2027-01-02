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
  assert.match(layout, /className="eylo-topnav-link"/);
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
  assert.match(layout, /<span className="sr-only xl:not-sr-only">\{t\('Ask EYRA'\)\}<\/span>/);
  assert.match(layout, /aria-label="Sign out of EYLO"/);
  assert.match(layout, /<span className="sr-only xl:not-sr-only">\{t\(signingOut \? 'Signing out…' : 'Sign out'\)\}<\/span>/);
});


test('desktop navigation is one top bar whose remaining places sit behind More', () => {
  const css = readFileSync(new URL('../src/components/layout/workspace-shell.css', import.meta.url), 'utf8');
  assert.match(layout, /aria-label="Workspace navigation" className="eylo-topnav hidden [^"]*lg:flex"/);
  assert.match(layout, /aria-expanded=\{moreOpen\} aria-controls="workspace-more"/);
  assert.match(layout, /\[\.\.\.SIDEBAR_WORKSPACE_NAV, ALL_TOOLS_NAV, \.\.\.ACCOUNT_NAV\]\.map/);
  assert.match(layout, /event\.key === 'Escape' && moreOpen/);
  assert.match(css, /\.eylo-topnav :is\(a, button\):focus-visible/);
  assert.doesNotMatch(layout, /desktop-workspace-sidebar/);
});
