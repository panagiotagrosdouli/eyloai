import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('public favicon reuses the established EYLO mark and supports the build base path', () => {
  const html = read('index.html');
  const icon = read('public/brand/eylo-mark.svg');
  const logo = read('public/brand/eylo-light.svg');
  assert.match(html, /rel="icon" type="image\/svg\+xml" href="%BASE_URL%brand\/eylo-mark\.svg"/);
  assert.doesNotMatch(html, /rel="icon"[^\n]*data:/);
  const markPaths = logo.split('\n').filter(line => line.startsWith('<path transform="translate(-185 0)"'));
  assert.equal(markPaths.length, 2);
  for (const path of markPaths) assert.ok(icon.includes(path));
  assert.match(icon, /viewBox="-4 -4 160 160"/);
  assert.doesNotMatch(icon, /<image|<script|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
});

test('public landing does not obscure first-time research discovery with an appearance overlay', () => {
  const landing = read('src/pages/Landing.jsx');
  assert.doesNotMatch(landing, /AppearanceChoice/);
  assert.match(landing, /<ThemeToggle\s*\/>/);
  assert.match(landing, /<form[^>]*role="search"/);
  assert.match(landing, /Discover research with original sources, think with EYRA/);
});
