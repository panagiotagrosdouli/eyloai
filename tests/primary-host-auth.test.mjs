import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { primaryHostAuthUrl } from '../src/lib/auth/primaryHost.mjs';

const PAGES = 'panagiotagrosdouli.github.io';

test('account entry pages on GitHub Pages open on the primary host', () => {
  for (const path of ['/login', '/register', '/forgot-password']) {
    assert.equal(primaryHostAuthUrl(PAGES, path), `https://eyloai.vercel.app${path}`);
  }
  assert.equal(primaryHostAuthUrl(PAGES, '/login/'), 'https://eyloai.vercel.app/login');
});

test('the return path survives and other parameters do not cross origins', () => {
  const target = new URL(primaryHostAuthUrl(PAGES, '/login', '?from=%2Fprojects%3Fnew%3D1%26idea%3Dx&token=secret'));
  assert.equal(target.searchParams.get('from'), '/projects?new=1&idea=x');
  assert.deepEqual([...target.searchParams.keys()], ['from']);
});

test('emailed links, public pages and other hosts stay where they are', () => {
  for (const path of ['/auth/callback', '/reset-password', '/discover', '/', '/login/extra']) {
    assert.equal(primaryHostAuthUrl(PAGES, path), null);
  }
  for (const host of ['eyloai.vercel.app', 'localhost', '127.0.0.1', `${PAGES}.evil.example`]) {
    assert.equal(primaryHostAuthUrl(host, '/login'), null);
  }
});

test('the application applies the redirect to every route', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /<PrimaryHostAuth>\s*<Routes>\s*<Route path="\/" /);
});
