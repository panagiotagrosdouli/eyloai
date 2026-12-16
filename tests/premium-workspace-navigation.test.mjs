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
  assert.match(layout, /title=\{item\.label\}/);
  assert.match(layout, /sr-only xl:not-sr-only/);
  assert.match(layout, /focus-visible:outline-primary xl:gap-2/);
});
